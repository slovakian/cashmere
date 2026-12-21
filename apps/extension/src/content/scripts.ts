import {
  DEFAULT_SETTINGS,
  resolvePageActivation,
  type CashmereSettings,
  type CurrencyCode,
} from '@cashmere/shared'
import {
  getBrowserApi,
  readLocalSettingsFast,
  readSettings,
  subscribeSettings,
} from '../lib/browser'
import { CostAnnotator } from './annotator'
import {
  classifyPageSignals,
  detectPageCurrencyHint,
  extractDocumentSignals,
  isNonShoppingHost,
} from './classifier'
import { scanPriceTargets } from './price-scanner'

/**
 * Cashmere content script entrypoint (run_at: document_start).
 *
 * Performance & Zero-CLS lifecycle (verified in spec/settings-sync.tla.ts and
 * spec/annotation-lifecycle.tla.ts):
 * 1. Reads cached settings from storage.local immediately (sub-ms), reconciling
 *    with storage.sync in the background.
 * 2. Stays completely asleep until Effective Wage is set and page is active.
 * 3. Runs initial scan pre-paint so inline Cost Annotations land in frame 1 (0 CLS).
 * 4. Batches SPA MutationObserver updates into coalesced microtasks/frames with
 *    a self-mutation guard and automatic floating fallback post-paint (0 CLS).
 */
export default function initial() {
  const hostname = location.hostname
  const annotator = new CostAnnotator(document)

  let settings: CashmereSettings = { ...DEFAULT_SETTINGS, siteOverrides: {} }
  let autoDetectedCommerce = false
  let pageCurrencyHint: CurrencyCode = 'USD'
  let painted = false
  let flushScheduled = false
  let selfMutating = false
  let destroyed = false
  let observer: MutationObserver | null = null
  let unsubStorage: (() => void) | null = null

  // Mark post-paint only after initial document parsing finishes and a frame commits
  const markPaintedAfterInitialFrame = () => {
    if (destroyed) return
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        painted = true
      })
    })
  }

  if (document.readyState === 'complete') {
    markPaintedAfterInitialFrame()
  } else {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        // Re-evaluate classifier once full head/body metadata & CTAs are parsed, BEFORE paint
        runFlush(false)
        markPaintedAfterInitialFrame()
      },
      { once: true }
    )
  }

  const runFlush = (allowInlineOnUserAction: boolean) => {
    if (destroyed) return
    flushScheduled = false

    // Fast path: if Effective Wage is unset or Cashmere is globally paused, stay completely asleep
    if (settings.effectiveWage === null || !settings.enabled) {
      if (annotator.annotatedCount > 0) {
        selfMutating = true
        annotator.clearAll()
        selfMutating = false
      }
      return
    }

    const signals = extractDocumentSignals(document, location)
    autoDetectedCommerce = classifyPageSignals(signals)

    const active = resolvePageActivation(settings, hostname, autoDetectedCommerce)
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

    pageCurrencyHint = detectPageCurrencyHint(document, hostname)

    selfMutating = true
    try {
      const targets = scanPriceTargets(root, {
        defaultDollarCurrency: pageCurrencyHint,
      })
      annotator.applyTargets(targets, settings, painted, allowInlineOnUserAction)
    } finally {
      selfMutating = false
    }
  }

  const scheduleFlush = (allowInlineOnUserAction = false) => {
    if (destroyed || flushScheduled) return
    flushScheduled = true
    if (!painted) {
      // Pre-paint: flush in microtask so inline annotations land BEFORE first paint
      queueMicrotask(() => runFlush(allowInlineOnUserAction))
    } else {
      requestAnimationFrame(() => runFlush(allowInlineOnUserAction))
    }
  }

  const startObserver = () => {
    if (observer || destroyed) return
    observer = new MutationObserver((mutations) => {
      if (selfMutating || destroyed) return
      // Ignore mutations solely inside our own overlay or data-cashmere-* attributes
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i]!
        if (m.type === 'attributes') continue
        const target = m.target
        if (target instanceof Element && target.hasAttribute('data-cashmere-overlay')) continue
        scheduleFlush(false)
        return
      }
    })
    observer.observe(document.documentElement, {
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

    // Completely asleep if wage unset or globally disabled (and no observer overhead!)
    if (settings.effectiveWage === null || !settings.enabled) {
      stopObserver()
      selfMutating = true
      annotator.clearAll()
      selfMutating = false
      return
    }

    // Even on obvious non-shopping hosts, stay zero-overhead unless Site Override forces ON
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

  // Respond to popup status queries (for Site Override display)
  const api = getBrowserApi()
  const handleMessage = (
    message: unknown,
    _sender: unknown,
    sendResponse: (res?: unknown) => void
  ) => {
    if (!message || typeof message !== 'object') return
    if ((message as { type?: string }).type !== 'cashmere:getStatus') return
    const signals = extractDocumentSignals(document, location)
    autoDetectedCommerce = classifyPageSignals(signals)
    sendResponse({
      autoDetectedCommerce,
      annotatedCount: annotator.annotatedCount,
    })
  }
  api.runtime?.onMessage?.addListener(handleMessage)

  // Fast pre-paint bootstrap: read storage.local immediately, then reconcile storage.sync
  void (async () => {
    const fast = await readLocalSettingsFast()
    if (destroyed) return
    if (fast) {
      applySettings(fast, false)
    }

    const authoritative = await readSettings()
    if (destroyed) return
    if (!fast || authoritative.revision > fast.revision) {
      applySettings(authoritative, false)
    }

    unsubStorage = subscribeSettings(authoritative.revision, (updated) => {
      applySettings(updated, true)
    })
  })()

  return () => {
    destroyed = true
    stopObserver()
    unsubStorage?.()
    api.runtime?.onMessage?.removeListener(handleMessage)
    annotator.destroy()
  }
}
