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
import { scanPriceTargets } from './price-scanner'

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
 * 5. Filters irrelevant MutationObserver noise (clocks, typing, analytics pixels), caches
 *    page classification & currency metadata per URL, adapts to SPA route changes & BFcache,
 *    and coalesces post-paint mutation bursts with leading-frame + trailing-cooldown batching.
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

  const runFlush = (allowInlineOnUserAction: boolean, forceClassify = false) => {
    if (destroyed) return
    flushScheduled = false
    pendingAllowInline = false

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
    return tag === 'META' || tag === 'TITLE' || (tag === 'SCRIPT' && (node as Element).getAttribute('type') === 'application/ld+json')
  }

  const isRelevantMutation = (mutations: readonly MutationRecord[]): boolean => {
    let sawRelevant = false

    // Cap per-callback inspection for pathological bulk DOM dumps (fall back to scheduling flush)
    if (mutations.length > 150) {
      invalidateMetadataCache()
      return true
    }

    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i]!
      if (m.type === 'attributes') continue

      const target = m.target
      if (target instanceof Element && target.hasAttribute('data-cashmere-overlay')) continue
      if (target === document.head) {
        invalidateMetadataCache()
        sawRelevant = true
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
          sawRelevant = true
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
              sawRelevant = true
            }
          }
        }
      }

      if (m.addedNodes.length > 0) {
        for (let j = 0; j < m.addedNodes.length; j++) {
          const added = m.addedNodes[j]!
          if (added.nodeType === 3) {
            const val = added.nodeValue ?? ''
            if (mightContainCurrencyHint(val)) {
              sawRelevant = true
            }
            continue
          }
          if (added.nodeType === 1) {
            const el = added as Element
            if (el.hasAttribute('data-cashmere-overlay')) continue
            if (isMetadataNode(el)) {
              invalidateMetadataCache()
              sawRelevant = true
              continue
            }
            if (NOISE_MUTATION_TAGS.has(el.tagName)) continue
            sawRelevant = true
          }
        }
      }
    }

    return sawRelevant
  }

  const startObserver = () => {
    if (observer || destroyed) return
    const targetNode = document.documentElement ?? document
    if (!targetNode) return
    observer = new MutationObserver((mutations) => {
      if (selfMutating || destroyed) return
      // Detect SPA client-side navigation (history.pushState / replaceState)
      if (location.href !== cachedHref) {
        invalidateMetadataCache()
        scheduleFlush(false)
        return
      }
      if (isRelevantMutation(mutations)) {
        scheduleFlush(false)
      }
    })
    observer.observe(targetNode, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  }

  const stopObserver = () => {
    observer?.disconnect()
    observer = null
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
