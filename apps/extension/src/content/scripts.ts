import {
  DEFAULT_SETTINGS,
  mightContainCurrencyHint,
  resolvePageActivation,
  type CashmereSettings,
  type PriceParseOptions,
} from '@cashmere/shared'
import {
  getBrowserApi,
  isExtensionContextAlive,
  mirrorLocalSettings,
  readLocalSettingsFast,
  readSettings,
  subscribeSettings,
} from '../lib/browser'
import { CostAnnotator } from './annotator'
import {
  classifyPageSignals,
  detectPageCurrencyOptions,
  extractDocumentSignals,
  isNonShoppingHost,
} from './classifier'
import { scanPriceTargets, type DetectedPriceTarget } from './price-scanner'

const NOISE_MUTATION_TAGS: ReadonlySet<string> = new Set([
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'NOSCRIPT',
  'SVG',
  'PATH',
  'IMG',
  'PICTURE',
  'SOURCE',
  'IFRAME',
  'CANVAS',
  'AUDIO',
  'VIDEO',
])

const POST_PAINT_COOLDOWN_MS = 100
const RECLASSIFY_COOLDOWN_MS = 250
const MAX_INCREMENTAL_ADDED_ROOTS = 40

function isHtmlDocument(doc: Document): boolean {
  const ct = doc.contentType
  if (ct && ct !== 'text/html' && ct !== 'application/xhtml+xml') {
    return false
  }
  const ns = doc.documentElement?.namespaceURI
  if (ns && ns !== 'http://www.w3.org/1999/xhtml') {
    return false
  }
  return true
}

/**
 * Cashmere content script entrypoint (run_at: document_start).
 *
 * Performance & Zero-CLS lifecycle (verified in spec/settings-sync.tla.ts,
 * spec/annotation-lifecycle.tla.ts, and spec/floating-visibility.tla.ts):
 * 1. Bails out immediately on non-HTML documents (XML/SVG/PDF/JSON).
 * 2. Reads cached settings from storage.local immediately (sub-ms), reconciling
 *    with storage.sync in the background and mirroring newer revisions locally.
 * 3. Stays completely asleep until Effective Wage is set and page is active.
 * 4. Runs initial scan pre-paint in microtask so inline Cost Annotations land in frame 1 (0 CLS).
 * 5. Annotates dynamically inserted DOM subtrees & open Shadow DOM widgets (e.g. Klarna/Afterpay
 *    installments, React PDP hydration, SPA routes) in a microtask BEFORE the browser paints
 *    those newly inserted nodes -> inline Cost Annotations with 0 CLS!
 * 6. Filters irrelevant MutationObserver noise, caches page classification & currency metadata
 *    per URL, adapts to SPA route changes & BFcache, and coalesces full post-paint reconciles.
 */
export default function initial() {
  if (!isHtmlDocument(document)) {
    return () => {}
  }

  const annotator = new CostAnnotator(document)

  let settings: CashmereSettings = { ...DEFAULT_SETTINGS, siteOverrides: {} }
  let autoDetectedCommerce = false
  let painted = false
  let flushScheduled = false
  let pendingAllowInline = false
  let pendingRafId: number | null = null
  let cooldownTimerId: ReturnType<typeof setTimeout> | null = null
  let lastPostPaintFlushAt = 0
  let selfMutating = false
  let destroyed = false
  let observer: MutationObserver | null = null
  let unsubStorage: (() => void) | null = null
  let paintObserver: PerformanceObserver | null = null
  let initialSettingsLoaded = false

  // Track open ShadowRoots we observe so async web component mounts (Klarna/Afterpay/Shopify)
  // are caught in a microtask before their first paint too.
  let observedShadowRoots = new WeakSet<ShadowRoot>()

  // Newly added DOM roots waiting for incremental pre-paint microtask annotation
  const pendingAddedRoots = new Set<Node>()
  let incrementalMicrotaskQueued = false

  // Per-URL cached classification & currency hints (invalidated on SPA route or <head> metadata change)
  let cachedHref = ''
  let metadataDirty = true
  let lastClassifiedAt = 0
  let cachedParseOptions: PriceParseOptions | null = null

  const invalidateMetadataCache = () => {
    metadataDirty = true
    cachedParseOptions = null
  }

  const hasBrowserPainted = (): boolean => {
    if (painted) return true
    try {
      if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
        if (performance.getEntriesByType('paint').length > 0) {
          painted = true
          return true
        }
      }
    } catch {
      // Ignore environments without Paint Timing API
    }
    return false
  }

  try {
    if (typeof PerformanceObserver !== 'undefined') {
      paintObserver = new PerformanceObserver((list) => {
        if (list.getEntries().length > 0) {
          painted = true
          paintObserver?.disconnect()
          paintObserver = null
        }
      })
      paintObserver.observe({ type: 'paint', buffered: true })
    }
  } catch {
    paintObserver = null
  }

  const markPaintedAfterInitialFrame = () => {
    if (destroyed || !initialSettingsLoaded) return
    requestAnimationFrame(() => {
      if (destroyed) return
      requestAnimationFrame(() => {
        painted = true
      })
    })
  }

  const observeOpenShadowRoots = (root: Node) => {
    if (!observer || destroyed) return
    const stack: Node[] = [root]
    let visited = 0
    while (stack.length > 0 && visited < 500) {
      const node = stack.pop()!
      visited++
      if (node.nodeType !== 1) continue
      const el = node as Element
      if (el.hasAttribute('data-cashmere-overlay') || NOISE_MUTATION_TAGS.has(el.tagName)) continue
      if (el.shadowRoot && !observedShadowRoots.has(el.shadowRoot)) {
        observedShadowRoots.add(el.shadowRoot)
        observer.observe(el.shadowRoot, {
          childList: true,
          subtree: true,
          characterData: true,
        })
        for (let c = el.shadowRoot.lastElementChild; c; c = c.previousElementSibling) {
          stack.push(c)
        }
      }
      for (let c = el.lastElementChild; c; c = c.previousElementSibling) {
        stack.push(c)
      }
    }
  }

  const getCurrentSignalsAndOptions = (
    forceRefresh: boolean
  ): { commerce: boolean; parseOptions: PriceParseOptions } => {
    const href = location.href
    const hostname = location.hostname
    const urlChanged = href !== cachedHref
    const now = performance.now()

    if (urlChanged) {
      cachedHref = href
      metadataDirty = true
      cachedParseOptions = null
      autoDetectedCommerce = false
      lastClassifiedAt = 0
    }

    const shouldReclassify =
      forceRefresh ||
      urlChanged ||
      metadataDirty ||
      (!autoDetectedCommerce && now - lastClassifiedAt >= RECLASSIFY_COOLDOWN_MS)

    if (shouldReclassify) {
      const signals = extractDocumentSignals(document, location)
      autoDetectedCommerce = classifyPageSignals(signals)
      lastClassifiedAt = now
      metadataDirty = false
    }

    if (!cachedParseOptions || forceRefresh || urlChanged) {
      cachedParseOptions = detectPageCurrencyOptions(document, hostname)
    }

    return {
      commerce: autoDetectedCommerce,
      parseOptions: cachedParseOptions,
    }
  }

  const flushAddedNodesPrePaint = () => {
    incrementalMicrotaskQueued = false
    if (destroyed || pendingAddedRoots.size === 0) return

    const batch = new Set(pendingAddedRoots)
    pendingAddedRoots.clear()

    if (!isExtensionContextAlive()) {
      teardown()
      return
    }
    if (settings.effectiveWage === null || !settings.enabled) return

    const urlChanged = location.href !== cachedHref
    const hostname = location.hostname
    const { commerce, parseOptions } = getCurrentSignalsAndOptions(urlChanged || metadataDirty)
    const active = resolvePageActivation(settings, hostname, commerce)
    if (!active) return

    // Deduplicate nested roots and expand tiny inline additions to their compact price parent
    const scanRoots: Element[] = []
    const seenRoots = new Set<Element>()

    for (const node of batch) {
      if (!node.isConnected) continue
      observeOpenShadowRoots(node)

      // Skip if an ancestor is already in the batch
      let ancestorInBatch = false
      let p = node.parentNode
      while (p) {
        if (batch.has(p)) {
          ancestorInBatch = true
          break
        }
        p = p.parentNode
      }
      if (ancestorInBatch) continue

      let scanEl: Element | null =
        node.nodeType === 1 ? (node as Element) : (node.parentElement ?? null)
      if (!scanEl) continue

      // If a small text/span fragment was inserted into a compact split-price wrapper
      // (e.g. appending <sup>99</sup> into <span>$29</span>), scan the parent wrapper too.
      if (
        scanEl.children.length === 0 &&
        scanEl.parentElement &&
        scanEl.parentElement.tagName !== 'BODY' &&
        scanEl.parentElement.tagName !== 'HTML' &&
        scanEl.parentElement.children.length <= 8
      ) {
        scanEl = scanEl.parentElement
      }

      if (!seenRoots.has(scanEl)) {
        seenRoots.add(scanEl)
        scanRoots.push(scanEl)
      }
    }

    if (scanRoots.length === 0) return

    const combinedTargets: DetectedPriceTarget[] = []
    const seenTargetEls = new Set<HTMLElement>()
    for (let i = 0; i < scanRoots.length; i++) {
      const found = scanPriceTargets(scanRoots[i]!, parseOptions)
      for (let j = 0; j < found.length; j++) {
        const t = found[j]!
        if (!seenTargetEls.has(t.element)) {
          seenTargetEls.add(t.element)
          combinedTargets.push(t)
        }
      }
    }

    const isPainted = hasBrowserPainted()
    selfMutating = true
    try {
      annotator.applyTargets(combinedTargets, settings, isPainted, false, {
        incremental: true,
        unpaintedRoots: batch,
      })
    } finally {
      selfMutating = false
    }
  }

  const scheduleIncrementalPrePaint = () => {
    if (destroyed || incrementalMicrotaskQueued) return
    incrementalMicrotaskQueued = true
    queueMicrotask(flushAddedNodesPrePaint)
  }

  const runFlush = (allowInlineOnUserAction: boolean, forceClassify = false) => {
    if (destroyed) return
    flushScheduled = false
    pendingAllowInline = false
    pendingAddedRoots.clear()

    if (!isExtensionContextAlive()) {
      teardown()
      return
    }

    // Fast path: if Effective Wage is unset or Cashmere is globally paused, stay completely asleep
    if (settings.effectiveWage === null || !settings.enabled) {
      if (annotator.annotatedCount > 0) {
        selfMutating = true
        annotator.clearAll()
        selfMutating = false
      }
      return
    }

    const hostname = location.hostname
    const { commerce, parseOptions } = getCurrentSignalsAndOptions(forceClassify)

    const active = resolvePageActivation(settings, hostname, commerce)
    if (!active) {
      if (annotator.annotatedCount > 0) {
        selfMutating = true
        annotator.clearAll()
        selfMutating = false
      }
      return
    }

    const root = document.body ?? document.documentElement
    if (!root) return

    observeOpenShadowRoots(root)

    const isPainted = hasBrowserPainted()
    if (isPainted) {
      lastPostPaintFlushAt = performance.now()
    }

    selfMutating = true
    try {
      const targets = scanPriceTargets(root, parseOptions)
      annotator.applyTargets(targets, settings, isPainted, allowInlineOnUserAction)
    } finally {
      selfMutating = false
    }
  }

  const executeScheduledFlush = () => {
    pendingRafId = null
    const allowInline = pendingAllowInline
    runFlush(allowInline, allowInline)
  }

  const scheduleFlush = (allowInlineOnUserAction = false) => {
    if (destroyed) return
    // Never drop allowInlineOnUserAction=true if a background flush was already pending!
    if (allowInlineOnUserAction) {
      pendingAllowInline = true
    }

    if (flushScheduled) {
      // If a user action arrives while sitting in a post-paint cooldown timer, promote immediately
      if (allowInlineOnUserAction && cooldownTimerId !== null) {
        clearTimeout(cooldownTimerId)
        cooldownTimerId = null
        pendingRafId = requestAnimationFrame(executeScheduledFlush)
      }
      return
    }

    flushScheduled = true
    if (!painted) {
      // Pre-paint: flush in microtask so inline annotations land BEFORE first paint (CLS = 0)
      queueMicrotask(() => {
        if (destroyed) return
        const allowInline = pendingAllowInline
        runFlush(allowInline, allowInline)
      })
      return
    }

    if (allowInlineOnUserAction) {
      pendingRafId = requestAnimationFrame(executeScheduledFlush)
      return
    }

    // Post-paint adaptive throttle: immediate rAF when idle, 100ms trailing coalesce during bursts
    const elapsed = performance.now() - lastPostPaintFlushAt
    if (elapsed >= POST_PAINT_COOLDOWN_MS) {
      pendingRafId = requestAnimationFrame(executeScheduledFlush)
    } else {
      const wait = Math.max(16, Math.round(POST_PAINT_COOLDOWN_MS - elapsed))
      cooldownTimerId = setTimeout(() => {
        cooldownTimerId = null
        if (destroyed) return
        pendingRafId = requestAnimationFrame(executeScheduledFlush)
      }, wait)
    }
  }

  const isMetadataNode = (node: Node): boolean => {
    if (node.nodeType !== 1) return false
    const tag = (node as Element).tagName
    return (
      tag === 'META' ||
      tag === 'TITLE' ||
      (tag === 'SCRIPT' && (node as Element).getAttribute('type') === 'application/ld+json')
    )
  }

  const inspectMutations = (
    mutations: readonly MutationRecord[]
  ): { needsFullFlush: boolean; collectedAdded: boolean } => {
    let needsFullFlush = false
    let collectedAdded = false

    // Cap per-callback inspection for pathological bulk DOM dumps (fall back to coalesced full flush)
    if (mutations.length > 150) {
      invalidateMetadataCache()
      return { needsFullFlush: true, collectedAdded: false }
    }

    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i]!
      if (m.type === 'attributes') continue

      const target = m.target
      if (target instanceof Element && target.hasAttribute('data-cashmere-overlay')) continue
      if (target === document.head) {
        invalidateMetadataCache()
        needsFullFlush = true
        continue
      }

      if (m.type === 'characterData') {
        const val = target.nodeValue ?? ''
        const parent = target.parentElement
        if (
          mightContainCurrencyHint(val) ||
          (parent &&
            (annotator.isTrackedElement(parent) ||
              Boolean(parent.closest('[data-cashmere-cost],[data-cashmere-hover]'))))
        ) {
          needsFullFlush = true
        }
        continue
      }

      // childList mutation
      if (m.removedNodes.length > 0) {
        for (let j = 0; j < m.removedNodes.length; j++) {
          const removed = m.removedNodes[j]!
          if (isMetadataNode(removed)) invalidateMetadataCache()
          if (annotator.annotatedCount > 0 && removed.nodeType === 1) {
            const el = removed as Element
            if (!el.hasAttribute('data-cashmere-overlay') && !NOISE_MUTATION_TAGS.has(el.tagName)) {
              needsFullFlush = true
            }
          }
        }
      }

      if (m.addedNodes.length > 0) {
        const isPaintedNow = hasBrowserPainted()
        for (let j = 0; j < m.addedNodes.length; j++) {
          const added = m.addedNodes[j]!
          if (added.nodeType === 3) {
            const val = added.nodeValue ?? ''
            if (mightContainCurrencyHint(val)) {
              if (!isPaintedNow) {
                collectedAdded = true
              } else if (pendingAddedRoots.size < MAX_INCREMENTAL_ADDED_ROOTS) {
                const textParent = added.parentElement
                const unpaintedNode: Node =
                  textParent &&
                  textParent.tagName !== 'BODY' &&
                  textParent.tagName !== 'HTML' &&
                  textParent.childNodes.length === 1
                    ? textParent
                    : added
                pendingAddedRoots.add(unpaintedNode)
                collectedAdded = true
              } else {
                needsFullFlush = true
              }
            }
            continue
          }
          if (added.nodeType === 1) {
            const el = added as Element
            if (el.hasAttribute('data-cashmere-overlay')) continue
            if (isMetadataNode(el)) {
              invalidateMetadataCache()
              needsFullFlush = true
              continue
            }
            if (NOISE_MUTATION_TAGS.has(el.tagName)) continue
            if (!isPaintedNow) {
              collectedAdded = true
            } else if (pendingAddedRoots.size < MAX_INCREMENTAL_ADDED_ROOTS) {
              pendingAddedRoots.add(el)
              collectedAdded = true
            } else {
              needsFullFlush = true
            }
          }
        }
      }
    }

    return { needsFullFlush, collectedAdded }
  }

  const startObserver = () => {
    if (observer || destroyed) return
    const targetNode = document.documentElement ?? document
    if (!targetNode) return
    observer = new MutationObserver((mutations) => {
      if (selfMutating || destroyed) return
      const urlChanged = location.href !== cachedHref
      if (urlChanged) {
        invalidateMetadataCache()
      }

      const { needsFullFlush, collectedAdded } = inspectMutations(mutations)

      if (painted && collectedAdded) {
        // Annotate freshly inserted DOM subtrees in a microtask BEFORE the browser paints them!
        scheduleIncrementalPrePaint()
      }

      if (urlChanged || needsFullFlush || (!painted && collectedAdded)) {
        scheduleFlush(false)
      }
    })
    observer.observe(targetNode, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    observeOpenShadowRoots(targetNode)
  }

  const stopObserver = () => {
    observer?.disconnect()
    observer = null
    observedShadowRoots = new WeakSet<ShadowRoot>()
    pendingAddedRoots.clear()
  }

  const applySettings = (next: CashmereSettings, fromUserChange: boolean) => {
    settings = next

    // Completely asleep if wage unset or globally disabled (zero observer overhead!)
    if (settings.effectiveWage === null || !settings.enabled) {
      stopObserver()
      selfMutating = true
      annotator.clearAll()
      selfMutating = false
      return
    }

    // Even on obvious non-shopping hosts, stay zero-overhead unless Site Override forces ON
    const hostname = location.hostname
    const hostBlocked = isNonShoppingHost(hostname)
    const normalizedHost = hostname.replace(/^www\./, '').toLowerCase()
    const override = settings.siteOverrides[normalizedHost] ?? 'auto'
    if (override === 'force_off' || (hostBlocked && override !== 'force_on')) {
      stopObserver()
      selfMutating = true
      annotator.clearAll()
      selfMutating = false
      return
    }

    startObserver()
    scheduleFlush(fromUserChange)
  }

  // Handle DOMContentLoaded pre-paint scan
  const handleDomContentLoaded = () => {
    if (destroyed) return
    invalidateMetadataCache()
    if (initialSettingsLoaded) {
      runFlush(false, true)
      markPaintedAfterInitialFrame()
    }
  }

  if (document.readyState !== 'loading') {
    hasBrowserPainted()
  } else {
    document.addEventListener('DOMContentLoaded', handleDomContentLoaded, { once: true })
  }

  // Handle SPA route transitions (Back/Forward + hash changes)
  const handleRouteChange = () => {
    if (destroyed) return
    invalidateMetadataCache()
    if (initialSettingsLoaded && settings.effectiveWage !== null && settings.enabled) {
      scheduleFlush(false)
    }
  }
  window.addEventListener('popstate', handleRouteChange, { passive: true })
  window.addEventListener('hashchange', handleRouteChange, { passive: true })

  // Handle Back-Forward Cache (BFcache) restoration: reconcile settings & floating pill coordinates
  const handlePageShow = (event: PageTransitionEvent) => {
    if (destroyed || !event.persisted) return
    invalidateMetadataCache()
    void (async () => {
      const latest = await readSettings()
      if (destroyed) return
      if (latest.revision > settings.revision) {
        applySettings(latest, true)
      } else {
        annotator.repositionFloating()
        scheduleFlush(false)
      }
    })()
  }
  window.addEventListener('pageshow', handlePageShow, { passive: true })

  // Respond to popup status queries (for Site Override & annotated count display)
  const api = getBrowserApi()
  const handleMessage = (
    message: unknown,
    _sender: unknown,
    sendResponse: (res?: unknown) => void
  ) => {
    if (destroyed || !message || typeof message !== 'object') return
    if ((message as { type?: string }).type !== 'cashmere:getStatus') return
    const { commerce } = getCurrentSignalsAndOptions(true)
    sendResponse({
      autoDetectedCommerce: commerce,
      annotatedCount: annotator.annotatedCount,
    })
  }
  api.runtime?.onMessage?.addListener(handleMessage)

  // Fast pre-paint bootstrap: read storage.local immediately, then reconcile storage.sync
  void (async () => {
    const fast = await readLocalSettingsFast()
    if (destroyed) return
    if (fast) {
      initialSettingsLoaded = true
      applySettings(fast, false)
      if (document.readyState !== 'loading') {
        markPaintedAfterInitialFrame()
      }
    }

    const authoritative = await readSettings()
    if (destroyed) return
    const firstLoad = !initialSettingsLoaded
    initialSettingsLoaded = true
    if (!fast || authoritative.revision > fast.revision) {
      applySettings(authoritative, false)
      // Warm storage.local so subsequent page loads get sub-ms pre-paint startup
      void mirrorLocalSettings(authoritative)
    }
    if (firstLoad && document.readyState !== 'loading') {
      markPaintedAfterInitialFrame()
    }

    unsubStorage = subscribeSettings(
      authoritative.revision,
      (updated) => {
        if (destroyed) return
        applySettings(updated, true)
      },
      authoritative
    )
  })()

  const teardown = () => {
    if (destroyed) return
    destroyed = true
    if (pendingRafId !== null) {
      cancelAnimationFrame(pendingRafId)
      pendingRafId = null
    }
    if (cooldownTimerId !== null) {
      clearTimeout(cooldownTimerId)
      cooldownTimerId = null
    }
    paintObserver?.disconnect()
    paintObserver = null
    stopObserver()
    unsubStorage?.()
    unsubStorage = null
    document.removeEventListener('DOMContentLoaded', handleDomContentLoaded)
    window.removeEventListener('popstate', handleRouteChange)
    window.removeEventListener('hashchange', handleRouteChange)
    window.removeEventListener('pageshow', handlePageShow)
    try {
      api.runtime?.onMessage?.removeListener(handleMessage)
    } catch {
      // Ignore if context already invalidated
    }
    annotator.destroy()
  }

  return teardown
}
