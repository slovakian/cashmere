import {
  buildPageExchangeRates,
  calculateTimeCost,
  formatCostAnnotation,
  selectBestPriceForTimeCost,
  type CashmereSettings,
  type DualCurrencyPair,
  type PurchasePrice,
  type TimeCost,
} from '@cashmere/shared'
import type { DetectedPriceTarget } from './price-scanner.ts'

const STYLE_TAG_ATTR = 'data-cashmere-style'
const OVERLAY_ATTR = 'data-cashmere-overlay'
const COST_ATTR = 'data-cashmere-cost'
const MODE_ATTR = 'data-cashmere-mode'
const VISUAL_ATTR = 'data-cashmere-visual'
const HOVER_ATTR = 'data-cashmere-hover'

const INLINE_STYLESHEET = `
[${COST_ATTR}][${MODE_ATTR}="inline"][${VISUAL_ATTR}="subtle"]::after {
  content: " " attr(${COST_ATTR});
  font-size: 0.84em;
  font-weight: 400;
  opacity: 0.65;
  white-space: nowrap;
  letter-spacing: normal;
  text-decoration: none;
  vertical-align: baseline;
  pointer-events: none;
}
[${COST_ATTR}][${MODE_ATTR}="inline"][${VISUAL_ATTR}="pill"]::after {
  content: attr(${COST_ATTR});
  display: inline-block;
  margin-inline-start: 0.35em;
  padding: 0.08em 0.42em;
  border-radius: 999px;
  font-size: 0.76em;
  font-weight: 500;
  line-height: 1.3;
  vertical-align: middle;
  white-space: nowrap;
  background: color-mix(in srgb, currentColor 9%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  opacity: 0.85;
  text-decoration: none;
  pointer-events: none;
}
[${COST_ATTR}][${MODE_ATTR}="replace"] {
  font-size: 0 !important;
  line-height: normal;
}
[${COST_ATTR}][${MODE_ATTR}="replace"] > * {
  font-size: 0 !important;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]::after {
  content: attr(${COST_ATTR});
  font-size: var(--cm-fs, 16px) !important;
  font-weight: inherit;
  opacity: 0.92;
  white-space: nowrap;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]:hover,
[${COST_ATTR}][${MODE_ATTR}="replace"]:focus-within {
  font-size: var(--cm-fs, inherit) !important;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]:hover > *,
[${COST_ATTR}][${MODE_ATTR}="replace"]:focus-within > * {
  font-size: inherit !important;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]:hover::after,
[${COST_ATTR}][${MODE_ATTR}="replace"]:focus-within::after {
  content: none;
}
`

const OVERLAY_SHADOW_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483647;
  contain: layout style;
}
.cm-pill {
  position: fixed;
  top: 0;
  left: 0;
  padding: 2px 7px;
  border-radius: 999px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: 0.01em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  background: rgba(247, 245, 242, 0.94);
  color: #3f3a34;
  border: 1px solid rgba(63, 58, 52, 0.16);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  backdrop-filter: blur(6px);
  will-change: transform;
  pointer-events: none;
}
@media (prefers-color-scheme: dark) {
  .cm-pill {
    background: rgba(32, 30, 28, 0.94);
    color: #e7e2da;
    border-color: rgba(231, 226, 218, 0.18);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.32);
  }
}
.cm-pill--hover {
  opacity: 0;
  transition: opacity 100ms ease;
}
.cm-pill--hover[data-visible="true"] {
  opacity: 1;
}
`

interface TrackedAnnotation {
  readonly element: HTMLElement
  readonly price: PurchasePrice
  readonly timeCost: TimeCost
  placement: 'inline' | 'floating' | 'hover'
  pillEl: HTMLSpanElement | null
}

/**
 * Measures whether an element sits inside a cramped / clipping / shift-sensitive container
 * where appending inline text could clip or shift layout (ADR 0003).
 *
 * Called ONLY in the batched READ phase before any DOM writes (zero layout thrashing).
 */
export function isCrampedContainer(el: HTMLElement): boolean {
  if (typeof getComputedStyle !== 'function') return false
  const style = getComputedStyle(el)
  if (
    style.overflowX === 'hidden' ||
    style.overflowX === 'clip' ||
    style.textOverflow === 'ellipsis'
  ) {
    return true
  }

  const parent = el.parentElement
  if (!parent) return false
  const parentStyle = getComputedStyle(parent)
  const parentClips =
    parentStyle.overflowX === 'hidden' ||
    parentStyle.overflowX === 'clip' ||
    parentStyle.textOverflow === 'ellipsis'

  if (parentClips) {
    const elRect = el.getBoundingClientRect()
    const parentRect = parent.getBoundingClientRect()
    if (parentRect.width > 0 && parentRect.right - elRect.right < 68) {
      return true
    }
  }

  return false
}

/**
 * Zero-CLS Cost Annotation renderer implementing the exact state machine
 * verified by apps/extension/spec/annotation-lifecycle.tla.ts:
 * - Pre-paint inline annotations via data-cashmere-cost + CSS ::after (0 extra DOM nodes,
 *   0 framework text-node mutations, 0 CLS).
 * - Automatic out-of-flow floating pill fallback for cramped containers and post-paint
 *   newly inserted elements (0 CLS).
 * - Dedicated top-level Shadow DOM overlay on document.documentElement for floating/hover pills.
 */
export class CostAnnotator {
  private styleEl: HTMLStyleElement | null = null
  private overlayHost: HTMLDivElement | null = null
  private shadowRoot: ShadowRoot | null = null
  private hoverPill: HTMLSpanElement | null = null
  private activeHoverTarget: HTMLElement | null = null
  private tracked = new Map<HTMLElement, TrackedAnnotation>()
  private scrollRafId: number | null = null
  private hoverListenersBound = false
  private scrollListenersBound = false

  constructor(private readonly doc: Document) {}

  get annotatedCount(): number {
    return this.tracked.size
  }

  ensureStyleInjected(): void {
    if (this.styleEl && this.styleEl.isConnected) return
    const existing = this.doc.querySelector<HTMLStyleElement>(`style[${STYLE_TAG_ATTR}]`)
    if (existing) {
      this.styleEl = existing
      return
    }
    const style = this.doc.createElement('style')
    style.setAttribute(STYLE_TAG_ATTR, 'true')
    style.textContent = INLINE_STYLESHEET
    const parent = this.doc.head ?? this.doc.documentElement
    parent?.appendChild(style)
    this.styleEl = style
  }

  private ensureOverlay(): ShadowRoot {
    if (this.shadowRoot && this.overlayHost?.isConnected) {
      return this.shadowRoot
    }
    const host = this.doc.createElement('div')
    host.setAttribute(OVERLAY_ATTR, 'true')
    host.style.cssText =
      'all: initial !important; position: fixed !important; inset: 0 !important; pointer-events: none !important; z-index: 2147483647 !important;'
    const shadow = host.attachShadow({ mode: 'open' })
    const style = this.doc.createElement('style')
    style.textContent = OVERLAY_SHADOW_CSS
    shadow.appendChild(style)

    const hoverPill = this.doc.createElement('span')
    hoverPill.className = 'cm-pill cm-pill--hover'
    hoverPill.setAttribute('role', 'tooltip')
    shadow.appendChild(hoverPill)

    // Mount on documentElement (never inside React/Vue #root or document.body)
    this.doc.documentElement?.appendChild(host)
    this.overlayHost = host
    this.shadowRoot = shadow
    this.hoverPill = hoverPill
    return shadow
  }

  private bindHoverListeners(): void {
    if (this.hoverListenersBound) return
    this.hoverListenersBound = true
    this.doc.addEventListener('pointerover', this.handlePointerOver, { passive: true })
    this.doc.addEventListener('pointerout', this.handlePointerOut, { passive: true })
    this.doc.addEventListener('focusin', this.handlePointerOver, { passive: true })
    this.doc.addEventListener('focusout', this.handlePointerOut, { passive: true })
  }

  private unbindHoverListeners(): void {
    if (!this.hoverListenersBound) return
    this.hoverListenersBound = false
    this.doc.removeEventListener('pointerover', this.handlePointerOver)
    this.doc.removeEventListener('pointerout', this.handlePointerOut)
    this.doc.removeEventListener('focusin', this.handlePointerOver)
    this.doc.removeEventListener('focusout', this.handlePointerOut)
  }

  private bindScrollListeners(): void {
    if (this.scrollListenersBound) return
    this.scrollListenersBound = true
    window.addEventListener('scroll', this.scheduleReposition, { passive: true, capture: true })
    window.addEventListener('resize', this.scheduleReposition, { passive: true })
  }

  private unbindScrollListeners(): void {
    if (!this.scrollListenersBound) return
    this.scrollListenersBound = false
    window.removeEventListener('scroll', this.scheduleReposition, true)
    window.removeEventListener('resize', this.scheduleReposition)
  }

  private handlePointerOver = (event: Event): void => {
    const target = event.target
    if (!(target instanceof Element)) return
    const hostEl = target.closest<HTMLElement>(`[${HOVER_ATTR}]`)
    if (!hostEl) return
    const text = hostEl.getAttribute(HOVER_ATTR)
    if (!text) return
    this.ensureOverlay()
    if (!this.hoverPill) return
    this.activeHoverTarget = hostEl
    this.hoverPill.textContent = text
    this.positionFloatingEl(this.hoverPill, hostEl)
    this.hoverPill.setAttribute('data-visible', 'true')
  }

  private handlePointerOut = (event: Event): void => {
    if (!this.activeHoverTarget || !this.hoverPill) return
    const related = (event as PointerEvent).relatedTarget
    if (related instanceof Node && this.activeHoverTarget.contains(related)) return
    this.activeHoverTarget = null
    this.hoverPill.removeAttribute('data-visible')
  }

  private scheduleReposition = (): void => {
    if (this.scrollRafId !== null) return
    this.scrollRafId = requestAnimationFrame(() => {
      this.scrollRafId = null
      this.repositionAllFloating()
    })
  }

  private positionFloatingEl(pill: HTMLSpanElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) {
      pill.style.display = 'none'
      return
    }
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (rect.bottom < -32 || rect.top > vh + 32 || rect.right < -32 || rect.left > vw + 32) {
      pill.style.display = 'none'
      return
    }
    pill.style.display = ''
    const x = Math.min(Math.max(4, Math.round(rect.right + 6)), Math.max(4, vw - 96))
    const y = Math.max(4, Math.round(rect.top + Math.max(0, (rect.height - 20) / 2)))
    pill.style.transform = `translate3d(${x}px, ${y}px, 0)`
  }

  private repositionAllFloating(): void {
    for (const entry of this.tracked.values()) {
      if (entry.placement === 'floating' && entry.pillEl) {
        if (!entry.element.isConnected) {
          this.removeEntry(entry.element)
          continue
        }
        this.positionFloatingEl(entry.pillEl, entry.element)
      }
    }
    if (this.activeHoverTarget && this.hoverPill) {
      this.positionFloatingEl(this.hoverPill, this.activeHoverTarget)
    }
  }

  private clearInlineAttrs(el: HTMLElement): void {
    el.removeAttribute(COST_ATTR)
    el.removeAttribute(MODE_ATTR)
    el.removeAttribute(VISUAL_ATTR)
    el.removeAttribute(HOVER_ATTR)
    el.style.removeProperty('--cm-fs')
  }

  private removeEntry(el: HTMLElement): void {
    const existing = this.tracked.get(el)
    if (!existing) return
    this.clearInlineAttrs(el)
    existing.pillEl?.remove()
    this.tracked.delete(el)
  }

  /**
   * Batched READ-then-WRITE annotation pass.
   * Matches apps/extension/spec/annotation-lifecycle.tla.ts:
   * - `painted === false`: renders inline pre-paint for non-cramped containers.
   * - `painted === true`: newly discovered nodes automatically fall back to out-of-flow
   *   floating pills (0 CLS), while already-inline nodes update in place without shift.
   */
  applyTargets(
    targets: readonly DetectedPriceTarget[],
    settings: CashmereSettings,
    painted: boolean,
    allowInlineOnUserAction = false
  ): void {
    this.ensureStyleInjected()

    const activeSet = new Set<HTMLElement>()

    // --- Phase 1: Batched READ (compute Time Costs, measure cramped/font-size before ANY writes) ---
    interface PlannedUpdate {
      readonly element: HTMLElement
      readonly price: PurchasePrice
      readonly timeCost: TimeCost
      readonly placement: 'inline' | 'floating' | 'hover'
      readonly formatted: string
      readonly fontSize: string | null
    }

    const plans: PlannedUpdate[] = []

    // Extract live page-calibrated FX rates from any verified dual-currency pairs on this page
    // (zero allocation on single-currency pages, zero network calls).
    let dualPairs: DualCurrencyPair[] | null = null
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]!
      if (t.alternativePrice) {
        if (!dualPairs) dualPairs = []
        dualPairs.push({ primary: t.price, alternative: t.alternativePrice })
      }
    }
    const pageRates = dualPairs ? buildPageExchangeRates(dualPairs) : undefined

    for (const target of targets) {
      const effectivePrice = selectBestPriceForTimeCost(
        target.price,
        target.alternativePrice,
        settings.homeCurrency
      )
      const timeCost = calculateTimeCost(effectivePrice, settings, pageRates)
      if (!timeCost) continue

      const el = target.element
      activeSet.add(el)

      const existing = this.tracked.get(el)
      const wasInline = existing?.placement === 'inline'

      let placement: 'inline' | 'floating' | 'hover'
      if (settings.displayMode === 'hover') {
        placement = 'hover'
      } else if (settings.displayMode === 'floating') {
        placement = 'floating'
      } else {
        // Inline or Replace: check cramped container & post-paint zero-CLS guard
        const cramped = isCrampedContainer(el)
        if (cramped) {
          placement = 'floating'
        } else if (painted && !wasInline && !allowInlineOnUserAction) {
          placement = 'floating'
        } else {
          placement = 'inline'
        }
      }

      const effectiveMode =
        placement === 'floating'
          ? 'floating'
          : placement === 'hover'
            ? 'hover'
            : settings.displayMode

      const formatted = formatCostAnnotation(timeCost, effectiveMode, settings.visualStyle)
      const fontSize =
        placement === 'inline' && settings.displayMode === 'replace' && typeof getComputedStyle === 'function'
          ? getComputedStyle(el).fontSize
          : null

      plans.push({
        element: el,
        price: target.price,
        timeCost,
        placement,
        formatted,
        fontSize,
      })
    }

    // --- Phase 2: Prune stale / removed annotations (no orphans invariant) ---
    for (const el of Array.from(this.tracked.keys())) {
      if (!el.isConnected || !activeSet.has(el)) {
        this.removeEntry(el)
      }
    }

    // --- Phase 3: Batched WRITE (zero layout thrashing) ---
    let hasFloating = false
    let hasHover = false

    for (const plan of plans) {
      const prev = this.tracked.get(plan.element)

      if (plan.placement === 'inline') {
        prev?.pillEl?.remove()
        plan.element.removeAttribute(HOVER_ATTR)

        if (plan.fontSize) {
          plan.element.style.setProperty('--cm-fs', plan.fontSize)
        } else {
          plan.element.style.removeProperty('--cm-fs')
        }

        const modeAttr = settings.displayMode === 'replace' ? 'replace' : 'inline'
        if (plan.element.getAttribute(COST_ATTR) !== plan.formatted) {
          plan.element.setAttribute(COST_ATTR, plan.formatted)
        }
        if (plan.element.getAttribute(MODE_ATTR) !== modeAttr) {
          plan.element.setAttribute(MODE_ATTR, modeAttr)
        }
        if (plan.element.getAttribute(VISUAL_ATTR) !== settings.visualStyle) {
          plan.element.setAttribute(VISUAL_ATTR, settings.visualStyle)
        }

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          timeCost: plan.timeCost,
          placement: 'inline',
          pillEl: null,
        })
      } else if (plan.placement === 'hover') {
        hasHover = true
        prev?.pillEl?.remove()
        this.clearInlineAttrs(plan.element)
        plan.element.setAttribute(HOVER_ATTR, plan.formatted)

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          timeCost: plan.timeCost,
          placement: 'hover',
          pillEl: null,
        })
      } else {
        hasFloating = true
        this.clearInlineAttrs(plan.element)
        const shadow = this.ensureOverlay()
        let pill = prev?.pillEl ?? null
        if (!pill || !pill.isConnected) {
          pill = this.doc.createElement('span')
          pill.className = 'cm-pill'
          shadow.appendChild(pill)
        }
        if (pill.textContent !== plan.formatted) {
          pill.textContent = plan.formatted
        }
        this.positionFloatingEl(pill, plan.element)

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          timeCost: plan.timeCost,
          placement: 'floating',
          pillEl: pill,
        })
      }
    }

    if (hasHover) {
      this.bindHoverListeners()
    } else {
      this.unbindHoverListeners()
    }

    if (hasFloating) {
      this.bindScrollListeners()
    } else {
      this.unbindScrollListeners()
    }
  }

  /** Removes every Cost Annotation cleanly (zero orphans, zero DOM residue). */
  clearAll(): void {
    for (const el of Array.from(this.tracked.keys())) {
      this.removeEntry(el)
    }
    this.activeHoverTarget = null
    this.hoverPill?.removeAttribute('data-visible')
    this.unbindHoverListeners()
    this.unbindScrollListeners()
    if (this.scrollRafId !== null) {
      cancelAnimationFrame(this.scrollRafId)
      this.scrollRafId = null
    }
  }

  destroy(): void {
    this.clearAll()
    this.overlayHost?.remove()
    this.overlayHost = null
    this.shadowRoot = null
    this.hoverPill = null
    this.styleEl?.remove()
    this.styleEl = null
  }
}
