import {
  DEFAULT_SETTINGS,
  getSiteOverride,
  mightContainCurrencyHint,
  resolvePageActivation,
  type CashmereSettings,
  type PriceParseOptions,
} from '@cashmere/shared'
import {
  areSettingsEqual,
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

type BootstrapState =
  | { readonly kind: 'booting' }
  | { readonly kind: 'ready'; readonly settings: CashmereSettings; readonly appliedRev: number }
  | { readonly kind: 'destroyed' }

type PaintPhase =
  | { readonly kind: 'pre_paint'; readonly paintObserver: PerformanceObserver | null }
  | {
      readonly kind: 'settling_frame_1'
      readonly paintObserver: PerformanceObserver | null
      readonly rafId: number
    }
  | {
      readonly kind: 'settling_frame_2'
      readonly paintObserver: PerformanceObserver | null
      readonly rafId: number
    }
  | { readonly kind: 'painted' }

type FlushSchedule =
  | { readonly kind: 'idle' }
  | { readonly kind: 'microtask'; readonly token: number; allowInline: boolean }
  | {
      readonly kind: 'cooldown'
      readonly timerId: ReturnType<typeof setTimeout>
      allowInline: boolean
    }
  | { readonly kind: 'raf'; readonly rafId: number; allowInline: boolean }

type IncrementalQueueState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'queued'; readonly token: number }

type ObserverState =
  | { readonly kind: 'stopped' }
  | {
      readonly kind: 'observing'
      readonly observer: MutationObserver
      readonly shadowRoots: WeakSet<ShadowRoot>
    }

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
 * spec/annotation-lifecycle.tla.ts, spec/floating-visibility.tla.ts, and
 * spec/content-scheduler.tla.ts):
 * 1. Bails out immediately on non-HTML documents (XML/SVG/PDF/JSON).
 * 2. Subscribes to storage.onChanged BEFORE async bootstrap reads so no
 *    live toggle/wage update during page load can ever be missed.
 * 3. Reads cached settings from storage.local immediately (sub-ms), reconciling
 *    with storage.sync in the background and mirroring newer revisions locally.
 * 4. Stays completely asleep until Effective Wage is set and page is active.
 * 5. Runs initial scan pre-paint in microtask so inline Cost Annotations land in frame 1 (0 CLS).
 * 6. Annotates dynamically inserted DOM subtrees & open Shadow DOM widgets (e.g. Klarna/Afterpay
 *    installments, React PDP hydration, SPA routes) in a microtask BEFORE the browser paints
 *    those newly inserted nodes -> inline Cost Annotations with 0 CLS!
 * 7. Filters irrelevant MutationObserver noise, caches page classification & currency metadata
 *    per URL, adapts to SPA route changes & BFcache, and coalesces full post-paint reconciles.
 */
export default function initial() {
  if (!isHtmlDocument(document)) {
    return () => {}
  }

  const annotator = new CostAnnotator(document)

  let bootState: BootstrapState = { kind: 'booting' }
  let paintPhase: PaintPhase = { kind: 'pre_paint', paintObserver: null }
  let flushSchedule: FlushSchedule = { kind: 'idle' }
  let flushToken = 0
  let incrementalState: IncrementalQueueState = { kind: 'idle' }
  let incrementalToken = 0
  let observerState: ObserverState = { kind: 'stopped' }
  let selfMutationDepth = 0
  let autoDetectedCommerce = false
  let lastPostPaintFlushAt = 0
  let unsubStorage: (() => void) | null = null

  // Newly added DOM roots waiting for incremental pre-paint microtask annotation
  const pendingAddedRoots = new Set<Node>()

  // Per-URL cached classification & currency hints (invalidated on SPA route or <head> metadata change)
  let cachedHref = ''
  let metadataDirty = true
  let lastClassifiedAt = 0
  let cachedParseOptions: PriceParseOptions | null = null

  const isDestroyed = (): boolean => bootState.kind === 'destroyed'

  const getActiveSettings = (): CashmereSettings =>
    bootState.kind === 'ready' ? bootState.settings : { ...DEFAULT_SETTINGS, siteOverrides: {} }

  const withSelfMutation = (fn: () => void): void => {
    selfMutationDepth++
    try {
      fn()
    } finally {
      selfMutationDepth--
    }
  }

  const invalidateMetadataCache = () => {
    metadataDirty = true
    cachedParseOptions = null
  }

  const cleanupPaintPhase = (nextPainted: boolean) => {
    if (paintPhase.kind === 'settling_frame_1' || paintPhase.kind === 'settling_frame_2') {
      cancelAnimationFrame(paintPhase.rafId)
    }
    if (paintPhase.kind !== 'painted') {
      paintPhase.paintObserver?.disconnect()
    }
    paintPhase = nextPainted ? { kind: 'painted' } : { kind: 'pre_paint', paintObserver: null }
  }

  const markPainted = () => {
    if (paintPhase.kind === 'painted') return
    cleanupPaintPhase(true)
  }

  const hasBrowserPainted = (): boolean => {
    if (paintPhase.kind === 'painted') return true
    try {
      if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
        if (performance.getEntriesByType('paint').length > 0) {
          markPainted()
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
      const po = new PerformanceObserver((list) => {
        if (isDestroyed()) {
          po.disconnect()
          return
        }
        if (list.getEntries().length > 0) {
          markPainted()
        }
      })
      po.observe({ type: 'paint', buffered: true })
      paintPhase = { kind: 'pre_paint', paintObserver: po }
    }
  } catch {
    paintPhase = { kind: 'pre_paint', paintObserver: null }
  }

  const beginPaintSettling = () => {
    if (isDestroyed() || bootState.kind !== 'ready') return
    if (paintPhase.kind !== 'pre_paint') return
    const po = paintPhase.paintObserver
    const raf1 = requestAnimationFrame(() => {
      if (isDestroyed() || paintPhase.kind !== 'settling_frame_1') return
      const raf2 = requestAnimationFrame(() => {
        if (isDestroyed() || paintPhase.kind !== 'settling_frame_2') return
        markPainted()
      })
      paintPhase = { kind: 'settling_frame_2', paintObserver: po, rafId: raf2 }
    })
    paintPhase = { kind: 'settling_frame_1', paintObserver: po, rafId: raf1 }
  }

  const cancelScheduledFlush = (): boolean => {
    const hadAllowInline = flushSchedule.kind !== 'idle' && flushSchedule.allowInline
    flushToken++
    if (flushSchedule.kind === 'cooldown') {
      clearTimeout(flushSchedule.timerId)
    } else if (flushSchedule.kind === 'raf') {
      cancelAnimationFrame(flushSchedule.rafId)
    }
    flushSchedule = { kind: 'idle' }
    return hadAllowInline
  }

  const cancelIncrementalFlush = () => {
    incrementalToken++
    incrementalState = { kind: 'idle' }
    pendingAddedRoots.clear()
  }

  const observeOpenShadowRoots = (root: Node) => {
    if (observerState.kind !== 'observing' || isDestroyed()) return
    const { observer, shadowRoots } = observerState
    const stack: Node[] = [root]
    let visited = 0
    while (stack.length > 0 && visited < 500) {
      const node = stack.pop()!
      visited++
      if (node.nodeType !== 1) continue
      const el = node as Element
      if (el.hasAttribute('data-cashmere-overlay') || NOISE_MUTATION_TAGS.has(el.tagName)) continue
      if (el.shadowRoot && !shadowRoots.has(el.shadowRoot)) {
        shadowRoots.add(el.shadowRoot)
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

  const flushAddedNodesPrePaint = (token: number) => {
    if (
      isDestroyed() ||
      incrementalState.kind !== 'queued' ||
      incrementalState.token !== token
    ) {
      return
    }
    incrementalState = { kind: 'idle' }
    if (pendingAddedRoots.size === 0) return

    const batch = new Set(pendingAddedRoots)
    pendingAddedRoots.clear()

    if (!isExtensionContextAlive()) {
      teardown()
      return
    }
    const settings = getActiveSettings()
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
    withSelfMutation(() => {
      annotator.applyTargets(combinedTargets, settings, isPainted, false, {
        incremental: true,
        unpaintedRoots: batch,
      })
    })
  }

  const scheduleIncrementalPrePaint = () => {
    if (isDestroyed() || incrementalState.kind === 'queued') return
    const token = ++incrementalToken
    incrementalState = { kind: 'queued', token }
    queueMicrotask(() => flushAddedNodesPrePaint(token))
  }

  const runFlush = (allowInlineOnUserAction: boolean, forceClassify = false) => {
    if (isDestroyed()) return
    // Any direct or scheduled flush cancels pending timers/rAFs/microtasks AND
    // preserves any pending user-initiated allowInline flag!
    const hadPendingAllowInline = cancelScheduledFlush()
    cancelIncrementalFlush()
    const effectiveAllowInline = allowInlineOnUserAction || hadPendingAllowInline
    const effectiveForceClassify = forceClassify || effectiveAllowInline

    if (!isExtensionContextAlive()) {
      teardown()
      return
    }

    const settings = getActiveSettings()
    // Fast path: if Effective Wage is unset or Cashmere is globally paused, stay completely asleep
    if (settings.effectiveWage === null || !settings.enabled) {
      if (annotator.annotatedCount > 0) {
        withSelfMutation(() => annotator.clearAll())
      }
      return
    }

    const hostname = location.hostname
    const { commerce, parseOptions } = getCurrentSignalsAndOptions(effectiveForceClassify)

    const active = resolvePageActivation(settings, hostname, commerce)
    if (!active) {
      if (annotator.annotatedCount > 0) {
        withSelfMutation(() => annotator.clearAll())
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

    withSelfMutation(() => {
      const targets = scanPriceTargets(root, parseOptions)
      annotator.applyTargets(targets, settings, isPainted, effectiveAllowInline)
    })
  }

  const scheduleRafFlush = (allowInline: boolean) => {
    const rafId = requestAnimationFrame(() => {
      if (isDestroyed() || flushSchedule.kind !== 'raf' || flushSchedule.rafId !== rafId) return
      const runAllowInline = flushSchedule.allowInline
      flushSchedule = { kind: 'idle' }
      runFlush(runAllowInline, runAllowInline)
    })
    flushSchedule = { kind: 'raf', rafId, allowInline }
  }

  const scheduleFlush = (allowInlineOnUserAction = false) => {
    if (isDestroyed()) return

    if (flushSchedule.kind !== 'idle') {
      // Never drop allowInlineOnUserAction=true if a background flush was already pending!
      if (allowInlineOnUserAction) {
        flushSchedule.allowInline = true
      }
      // If a user action arrives while sitting in a post-paint cooldown timer, promote immediately
      if (allowInlineOnUserAction && flushSchedule.kind === 'cooldown') {
        clearTimeout(flushSchedule.timerId)
        scheduleRafFlush(true)
      }
      return
    }

    const isPainted = hasBrowserPainted()
    if (!isPainted) {
      // Pre-paint: flush in microtask so inline annotations land BEFORE first paint (CLS = 0)
      const token = ++flushToken
      flushSchedule = { kind: 'microtask', token, allowInline: allowInlineOnUserAction }
      queueMicrotask(() => {
        if (
          isDestroyed() ||
          flushSchedule.kind !== 'microtask' ||
          flushSchedule.token !== token
        ) {
          return
        }
        const runAllowInline = flushSchedule.allowInline
        flushSchedule = { kind: 'idle' }
        runFlush(runAllowInline, runAllowInline)
      })
      return
    }

    if (allowInlineOnUserAction) {
      scheduleRafFlush(true)
      return
    }

    // Post-paint adaptive throttle: immediate rAF when idle, 100ms trailing coalesce during bursts
    const elapsed = performance.now() - lastPostPaintFlushAt
    if (elapsed >= POST_PAINT_COOLDOWN_MS) {
      scheduleRafFlush(false)
    } else {
      const wait = Math.max(16, Math.round(POST_PAINT_COOLDOWN_MS - elapsed))
      const timerId = setTimeout(() => {
        if (
          isDestroyed() ||
          flushSchedule.kind !== 'cooldown' ||
          flushSchedule.timerId !== timerId
        ) {
          return
        }
        const runAllowInline = flushSchedule.allowInline
        scheduleRafFlush(runAllowInline)
      }, wait)
      flushSchedule = { kind: 'cooldown', timerId, allowInline: false }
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
    if (observerState.kind === 'observing' || isDestroyed()) return
    const targetNode = document.documentElement ?? document
    if (!targetNode) return
    const observer = new MutationObserver((mutations) => {
      if (selfMutationDepth > 0 || isDestroyed()) return
      const urlChanged = location.href !== cachedHref
      if (urlChanged) {
        invalidateMetadataCache()
      }

      const { needsFullFlush, collectedAdded } = inspectMutations(mutations)
      const isPaintedNow = hasBrowserPainted()

      if (isPaintedNow && collectedAdded) {
        // Annotate freshly inserted DOM subtrees in a microtask BEFORE the browser paints them!
        scheduleIncrementalPrePaint()
      }

      if (urlChanged || needsFullFlush || (!isPaintedNow && collectedAdded)) {
        scheduleFlush(false)
      }
    })
    observerState = {
      kind: 'observing',
      observer,
      shadowRoots: new WeakSet<ShadowRoot>(),
    }
    observer.observe(targetNode, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    observeOpenShadowRoots(targetNode)
  }

  const stopObserver = () => {
    if (observerState.kind === 'observing') {
      observerState.observer.disconnect()
    }
    observerState = { kind: 'stopped' }
    cancelIncrementalFlush()
  }

  const applySettings = (next: CashmereSettings, fromUserChange: boolean) => {
    if (isDestroyed()) return
    const wasBooting = bootState.kind === 'booting'
    if (bootState.kind === 'ready') {
      if (next.revision < bootState.appliedRev) return
      if (next.revision === bootState.appliedRev && areSettingsEqual(bootState.settings, next)) {
        return
      }
    }
    bootState = { kind: 'ready', settings: next, appliedRev: next.revision }

    // Completely asleep if wage unset or globally disabled (zero observer/timer overhead!)
    if (next.effectiveWage === null || !next.enabled) {
      cancelScheduledFlush()
      stopObserver()
      withSelfMutation(() => annotator.clearAll())
      if (wasBooting && document.readyState !== 'loading') {
        beginPaintSettling()
      }
      return
    }

    // Even on obvious non-shopping hosts, stay zero-overhead unless Site Override forces ON
    const hostname = location.hostname
    const hostBlocked = isNonShoppingHost(hostname)
    const override = getSiteOverride(next, hostname)
    if (override === 'force_off' || (hostBlocked && override !== 'force_on')) {
      cancelScheduledFlush()
      stopObserver()
      withSelfMutation(() => annotator.clearAll())
      if (wasBooting && document.readyState !== 'loading') {
        beginPaintSettling()
      }
      return
    }

    startObserver()
    scheduleFlush(fromUserChange)
    if (wasBooting && document.readyState !== 'loading') {
      beginPaintSettling()
    }
  }

  // Handle DOMContentLoaded pre-paint scan
  const handleDomContentLoaded = () => {
    if (isDestroyed()) return
    invalidateMetadataCache()
    if (bootState.kind === 'ready') {
      runFlush(false, true)
      beginPaintSettling()
    }
  }

  if (document.readyState !== 'loading') {
    hasBrowserPainted()
  } else {
    document.addEventListener('DOMContentLoaded', handleDomContentLoaded, { once: true })
  }

  // Handle SPA route transitions (Back/Forward + hash changes)
  const handleRouteChange = () => {
    if (isDestroyed()) return
    invalidateMetadataCache()
    if (bootState.kind === 'ready') {
      const s = bootState.settings
      if (s.effectiveWage !== null && s.enabled) {
        scheduleFlush(false)
      }
    }
  }
  window.addEventListener('popstate', handleRouteChange, { passive: true })
  window.addEventListener('hashchange', handleRouteChange, { passive: true })

  // Handle Back-Forward Cache (BFcache) restoration: reconcile settings & floating pill coordinates
  const handlePageShow = (event: PageTransitionEvent) => {
    if (isDestroyed() || !event.persisted) return
    invalidateMetadataCache()
    void (async () => {
      const latest = await readSettings()
      if (isDestroyed()) return
      if (bootState.kind !== 'ready' || latest.revision > bootState.appliedRev) {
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
    if (isDestroyed() || !message || typeof message !== 'object') return
    if ((message as { type?: string }).type !== 'cashmere:getStatus') return
    const { commerce } = getCurrentSignalsAndOptions(true)
    sendResponse({
      autoDetectedCommerce: commerce,
      annotatedCount: annotator.annotatedCount,
    })
  }
  api.runtime?.onMessage?.addListener(handleMessage)

  // Subscribe to storage.onChanged BEFORE async bootstrap reads so updates arriving
  // during tab startup are never missed (verified in spec/settings-sync.tla.ts).
  unsubStorage = subscribeSettings(0, (updated) => {
    if (isDestroyed()) return
    applySettings(updated, true)
  })

  // Fast pre-paint bootstrap: read storage.local immediately, then reconcile storage.sync
  void (async () => {
    const fast = await readLocalSettingsFast()
    if (isDestroyed()) return
    if (fast) {
      applySettings(fast, false)
    }

    const authoritative = await readSettings()
    if (isDestroyed()) return
    applySettings(authoritative, false)
    // Warm storage.local monotonically so subsequent page loads get sub-ms pre-paint startup
    void mirrorLocalSettings(authoritative)
  })()

  const teardown = () => {
    if (isDestroyed()) return
    bootState = { kind: 'destroyed' }
    cancelScheduledFlush()
    cleanupPaintPhase(false)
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
