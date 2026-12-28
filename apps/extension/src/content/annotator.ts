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
import {
  computePillPlacement,
  inspectAnchorGeometry,
  isAnchorOccluded,
} from './floating-layout.ts'
import type { DetectedPriceTarget } from './price-scanner.ts'

const STYLE_TAG_ATTR = 'data-cashmere-style'
const OVERLAY_ATTR = 'data-cashmere-overlay'
const EXTENSION_ROOT_ATTR = 'data-extension-root'
const COST_ATTR = 'data-cashmere-cost'
const MODE_ATTR = 'data-cashmere-mode'
const VISUAL_ATTR = 'data-cashmere-visual'
const HOVER_ATTR = 'data-cashmere-hover'

const INLINE_STYLESHEET = `
[${COST_ATTR}][${MODE_ATTR}="inline"][${VISUAL_ATTR}="subtle"]::after {
  content: attr(${COST_ATTR});
  display: inline-block;
  margin-inline-start: 0.3em;
  font-size: 0.84em;
  font-weight: 400;
  font-style: normal;
  line-height: 1;
  text-transform: none;
  font-variant-numeric: tabular-nums;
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
  font-style: normal;
  text-transform: none;
  font-variant-numeric: tabular-nums;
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
  line-height: var(--cm-lh, normal);
}
[${COST_ATTR}][${MODE_ATTR}="replace"] * {
  font-size: 0 !important;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]::after {
  content: attr(${COST_ATTR});
  font-size: var(--cm-fs, 16px) !important;
  line-height: var(--cm-lh, normal);
  font-weight: inherit;
  font-style: normal;
  text-transform: none;
  font-variant-numeric: tabular-nums;
  opacity: 0.92;
  white-space: nowrap;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]:hover,
[${COST_ATTR}][${MODE_ATTR}="replace"]:focus-within {
  font-size: var(--cm-fs, revert) !important;
  line-height: var(--cm-lh, revert);
}
[${COST_ATTR}][${MODE_ATTR}="replace"]:hover *,
[${COST_ATTR}][${MODE_ATTR}="replace"]:focus-within * {
  font-size: revert !important;
}
[${COST_ATTR}][${MODE_ATTR}="replace"]:hover::after,
[${COST_ATTR}][${MODE_ATTR}="replace"]:focus-within::after {
  content: none;
}
`

/**
 * Dual-layer Shadow DOM overlay:
 * - `:host` sits at (0, 0) of the initial containing block (`position: absolute`, NO `contain: layout`),
 *   so normal-flow `.cm-pill` elements scroll in 100% hardware GPU-compositor lockstep with the page
 *   (zero scroll lag, zero JS repositioning writes during steady root scrolling!).
 * - `.cm-pill--fixed` (for prices inside `position: fixed` bars/modals & hover tooltips) uses
 *   `position: fixed` directly against the viewport (also zero scroll lag!).
 * - No per-pill `backdrop-filter` or `will-change: transform` so 50+ pills never burn VRAM or cause GPU blur jank.
 */
const OVERLAY_SHADOW_CSS = `
:host {
  all: initial;
  display: block;
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  overflow: visible;
  pointer-events: none;
  z-index: 2147483647;
}
.cm-pill {
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  padding: 2px 7px;
  border-radius: 999px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: 0.01em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  background: rgba(247, 245, 242, 0.96);
  color: #2f2b26;
  border: 1px solid rgba(47, 43, 38, 0.16);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.09);
  pointer-events: none;
  contain: layout style;
}
.cm-pill--fixed {
  position: fixed;
}
@media (prefers-color-scheme: dark) {
  .cm-pill {
    background: rgba(32, 30, 28, 0.96);
    color: #ece7df;
    border-color: rgba(236, 231, 223, 0.2);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.36);
  }
}
.cm-pill--hover {
  position: fixed;
  opacity: 0;
  transition: opacity 90ms ease;
}
.cm-pill--hover[data-visible="true"] {
  opacity: 1;
}
`

interface TrackedAnnotation {
  readonly element: HTMLElement
  price: PurchasePrice
  alternativePrice?: PurchasePrice
  timeCost: TimeCost
  placement: 'inline' | 'floating' | 'hover'
  pillEl: HTMLSpanElement | null
  pillText: string
  originalFontSize: string | null
  originalLineHeight: string | null
  // Cached last-written pill state so steady-state root scroll performs ZERO style mutations
  lastVisible: boolean
  lastLayer: 'doc' | 'fixed'
  lastTx: number
  lastTy: number
}

interface PillSize {
  readonly w: number
  readonly h: number
}

const DEFAULT_PILL_HEIGHT = 20
const MAX_RESIZE_OBSERVED_ANCHORS = 60

function estimatePillSize(text: string): PillSize {
  return {
    w: Math.max(36, Math.round(text.length * 6.8 + 16)),
    h: DEFAULT_PILL_HEIGHT,
  }
}

function hasAuthorAfterPseudo(el: HTMLElement): boolean {
  if (el.hasAttribute(COST_ATTR)) return false
  if (typeof getComputedStyle !== 'function') return false
  try {
    const afterContent = getComputedStyle(el, '::after').content
    return Boolean(afterContent && afterContent !== 'none' && afterContent !== 'normal')
  } catch {
    return false
  }
}

/**
 * Measures whether an element sits inside a cramped / clipping / shift-sensitive container
 * (or already owns a site `::after` pseudo-element or ShadowRoot) where appending inline
 * `::after` text could clip, break author UI, or shift surrounding layout (ADR 0003).
 *
 * Called ONLY in the batched READ phase before any DOM writes (zero layout thrashing).
 */
export function isCrampedContainer(
  el: HTMLElement,
  getStyle?: (node: Element) => CSSStyleDeclaration,
  getRect?: (node: Element) => DOMRect
): boolean {
  // Elements inside a foreign ShadowRoot cannot be styled by document.head's stylesheet
  if (typeof ShadowRoot !== 'undefined' && el.getRootNode() instanceof ShadowRoot) {
    return true
  }

  if (typeof getComputedStyle !== 'function') return false
  const readStyle = getStyle ?? ((node: Element) => getComputedStyle(node))
  const readRect = getRect ?? ((node: Element) => node.getBoundingClientRect())

  // Never clobber an author-defined ::after pseudo-element (e.g. stretched card link, icon, badge)
  if (hasAuthorAfterPseudo(el)) {
    return true
  }

  const style = readStyle(el)
  if (style.display === 'grid' || style.display === 'inline-grid') {
    return true
  }
  if (
    (style.display === 'flex' || style.display === 'inline-flex') &&
    (style.flexDirection.startsWith('column') ||
      style.justifyContent === 'space-between' ||
      style.justifyContent === 'space-around' ||
      style.justifyContent === 'space-evenly')
  ) {
    return true
  }

  if (style.textOverflow === 'ellipsis') {
    return true
  }

  let elRect: DOMRect | null = null
  if (
    (style.overflowX === 'hidden' || style.overflowX === 'clip') &&
    style.display !== 'inline'
  ) {
    elRect = readRect(el)
    if (style.whiteSpace === 'nowrap' || elRect.width < 160 || el.scrollWidth > el.clientWidth) {
      return true
    }
  }

  // Check up to 3 enclosing ancestors for tight horizontal clipping containers
  let anc: HTMLElement | null = el.parentElement
  for (let depth = 0; anc && depth < 3; depth++, anc = anc.parentElement) {
    if (anc.tagName === 'BODY' || anc.tagName === 'HTML') break
    const ancStyle = readStyle(anc)
    if (ancStyle.display === 'inline') continue

    const ancClips =
      ancStyle.overflowX === 'hidden' ||
      ancStyle.overflowX === 'clip' ||
      ancStyle.textOverflow === 'ellipsis'

    if (ancClips) {
      if (!elRect) elRect = readRect(el)
      const ancRect = readRect(anc)
      if (ancRect.width > 0 && ancRect.right - elRect.right < 68) {
        return true
      }
    }
  }

  return false
}

/**
 * Zero-CLS Cost Annotation renderer implementing the state machines verified by
 * apps/extension/spec/annotation-lifecycle.tla.ts and
 * apps/extension/spec/floating-visibility.tla.ts:
 * - Pre-paint inline annotations via data-cashmere-cost + CSS ::after (0 extra DOM nodes,
 *   0 framework text-node mutations, 0 CLS).
 * - Automatic out-of-flow floating pill fallback for cramped containers, shadow DOM prices,
 *   author `::after` elements, and post-paint newly inserted elements (0 CLS).
 * - Dual-layer top-level Shadow DOM overlay (document-space for normal flow = 0ms scroll lag,
 *   viewport-space for fixed elements & hover tooltips) with overflow clipping, viewport-edge
 *   culling, opaque-occluder hiding, and ResizeObserver tracking.
 */
export class CostAnnotator {
  private styleEl: HTMLStyleElement | null = null
  private overlayHost: HTMLDivElement | null = null
  private shadowRoot: ShadowRoot | null = null
  private hoverPill: HTMLSpanElement | null = null
  private activeHoverTarget: HTMLElement | null = null
  private tracked = new Map<HTMLElement, TrackedAnnotation>()
  private pillSizeCache = new Map<string, PillSize>()

  private repositionMicrotaskQueued = false
  private repositionRafId: number | null = null
  private hoverListenersBound = false
  private scrollListenersBound = false
  private resizeObserver: ResizeObserver | null = null
  private attrObserver: MutationObserver | null = null
  private observedResizeTargets = new Set<Element>()
  private destroyed = false

  constructor(private readonly doc: Document) {}

  get annotatedCount(): number {
    return this.tracked.size
  }

  hasFloatingPills(): boolean {
    for (const entry of this.tracked.values()) {
      if (entry.placement === 'floating') return true
    }
    return false
  }

  isTrackedElement(el: Element): boolean {
    return el instanceof HTMLElement && this.tracked.has(el)
  }

  getTrackedTargets(): DetectedPriceTarget[] {
    const out: DetectedPriceTarget[] = []
    for (const entry of this.tracked.values()) {
      if (!entry.element.isConnected) continue
      out.push({
        element: entry.element,
        price: entry.price,
        ...(entry.alternativePrice ? { alternativePrice: entry.alternativePrice } : {}),
        rawText: '',
      })
    }
    return out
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
    host.setAttribute(EXTENSION_ROOT_ATTR, 'cashmere')
    host.style.cssText =
      'all: initial !important; display: block !important; position: absolute !important; top: 0 !important; left: 0 !important; width: 0 !important; height: 0 !important; overflow: visible !important; pointer-events: none !important; z-index: 2147483647 !important;'
    const shadow = host.attachShadow({ mode: 'open' })
    const style = this.doc.createElement('style')
    style.textContent = OVERLAY_SHADOW_CSS
    shadow.appendChild(style)

    const hoverPill = this.doc.createElement('span')
    hoverPill.className = 'cm-pill cm-pill--hover'
    hoverPill.setAttribute('role', 'tooltip')
    hoverPill.style.display = 'none'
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
    this.doc.addEventListener('keydown', this.handleKeyDown, { passive: true })
  }

  private unbindHoverListeners(): void {
    if (!this.hoverListenersBound) return
    this.hoverListenersBound = false
    this.doc.removeEventListener('pointerover', this.handlePointerOver)
    this.doc.removeEventListener('pointerout', this.handlePointerOut)
    this.doc.removeEventListener('focusin', this.handlePointerOver)
    this.doc.removeEventListener('focusout', this.handlePointerOut)
    this.doc.removeEventListener('keydown', this.handleKeyDown)
  }

  private bindScrollListeners(): void {
    if (this.scrollListenersBound) return
    this.scrollListenersBound = true
    window.addEventListener('scroll', this.scheduleRepositionSync, { passive: true, capture: true })
    window.addEventListener('resize', this.scheduleRepositionFrame, { passive: true })
    window.visualViewport?.addEventListener('scroll', this.scheduleRepositionSync, { passive: true })
    window.visualViewport?.addEventListener('resize', this.scheduleRepositionFrame, { passive: true })
    this.doc.addEventListener('transitionend', this.scheduleRepositionFrame, {
      passive: true,
      capture: true,
    })
    this.doc.addEventListener('animationend', this.scheduleRepositionFrame, {
      passive: true,
      capture: true,
    })

    // Observe visibility/layout-changing attributes (class/style/hidden/open) while floating
    // pills exist so class-toggled modals, drawers, accordions, tabs, and transform carousels
    // update floating pill visibility immediately. Shadow DOM pill style writes never trigger this.
    if (!this.attrObserver && typeof MutationObserver !== 'undefined' && this.doc.documentElement) {
      this.attrObserver = new MutationObserver((mutations) => {
        if (this.destroyed) return
        for (let i = 0; i < mutations.length; i++) {
          const target = mutations[i]!.target
          if (target === this.overlayHost) continue
          if (target instanceof Element && target.hasAttribute(OVERLAY_ATTR)) continue
          this.scheduleRepositionFrame()
          return
        }
      })
      this.attrObserver.observe(this.doc.documentElement, {
        attributes: true,
        subtree: true,
        attributeFilter: ['class', 'style', 'hidden', 'open', 'aria-hidden', 'aria-modal'],
      })
    }
  }

  private unbindScrollListeners(): void {
    if (!this.scrollListenersBound) return
    this.scrollListenersBound = false
    window.removeEventListener('scroll', this.scheduleRepositionSync, true)
    window.removeEventListener('resize', this.scheduleRepositionFrame)
    window.visualViewport?.removeEventListener('scroll', this.scheduleRepositionSync)
    window.visualViewport?.removeEventListener('resize', this.scheduleRepositionFrame)
    this.doc.removeEventListener('transitionend', this.scheduleRepositionFrame, true)
    this.doc.removeEventListener('animationend', this.scheduleRepositionFrame, true)
    this.attrObserver?.disconnect()
    this.attrObserver = null
  }

  private syncResizeObserver(floatingElements: readonly HTMLElement[]): void {
    if (floatingElements.length === 0) {
      if (this.resizeObserver) {
        this.resizeObserver.disconnect()
        this.observedResizeTargets.clear()
      }
      return
    }
    if (typeof ResizeObserver === 'undefined') return
    if (!this.resizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        this.scheduleRepositionFrame()
      })
    }

    const desired = new Set<Element>()
    if (this.doc.body) desired.add(this.doc.body)
    const limit = Math.min(floatingElements.length, MAX_RESIZE_OBSERVED_ANCHORS)
    for (let i = 0; i < limit; i++) {
      desired.add(floatingElements[i]!)
    }

    for (const prev of Array.from(this.observedResizeTargets)) {
      if (!desired.has(prev)) {
        this.resizeObserver.unobserve(prev)
        this.observedResizeTargets.delete(prev)
      }
    }
    for (const next of desired) {
      if (!this.observedResizeTargets.has(next)) {
        this.resizeObserver.observe(next)
        this.observedResizeTargets.add(next)
      }
    }
  }

  private hideHoverPill(): void {
    this.activeHoverTarget = null
    if (this.hoverPill) {
      this.hoverPill.removeAttribute('data-visible')
      this.hoverPill.style.display = 'none'
    }
    if (!this.hasFloatingPills()) {
      this.unbindScrollListeners()
    }
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.activeHoverTarget) {
      this.hideHoverPill()
    }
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
    if (this.hoverPill.textContent !== text) {
      this.hoverPill.textContent = text
    }
    this.hoverPill.style.display = ''
    this.bindScrollListeners()
    this.repositionAllFloating()
  }

  private handlePointerOut = (event: Event): void => {
    if (!this.activeHoverTarget || !this.hoverPill) return
    const related = (event as PointerEvent).relatedTarget
    if (related instanceof Node && this.activeHoverTarget.contains(related)) return
    this.hideHoverPill()
  }

  /**
   * Coalesces scroll events via queueMicrotask so nested-scroll / sticky / visibility
   * updates execute in step 1 of the browser rendering pipeline — guaranteed BEFORE Paint
   * of the EXACT SAME frame (eliminating the classic 1-frame scroll-rAF lag).
   */
  private scheduleRepositionSync = (): void => {
    if (this.destroyed || this.repositionMicrotaskQueued) return
    this.repositionMicrotaskQueued = true
    queueMicrotask(() => {
      this.repositionMicrotaskQueued = false
      if (this.destroyed) return
      this.repositionAllFloating()
    })
  }

  /**
   * Coalesces ResizeObserver / resize / transitionend updates into the next animation frame
   * (prevents ResizeObserver loop warnings while keeping layout shifts tightly tracked).
   */
  private scheduleRepositionFrame = (): void => {
    if (this.destroyed || this.repositionRafId !== null) return
    this.repositionRafId = requestAnimationFrame(() => {
      this.repositionRafId = null
      if (this.destroyed) return
      this.repositionAllFloating()
    })
  }

  /** Public hook for BFcache restore (`pageshow`) or external layout invalidations. */
  repositionFloating(): void {
    if (this.destroyed) return
    if (this.hasFloatingPills() || this.activeHoverTarget) {
      this.repositionAllFloating()
    }
  }

  private measurePillSize(pill: HTMLSpanElement, text: string, currentlyVisible: boolean): PillSize {
    const cached = this.pillSizeCache.get(text)
    if (cached) return cached
    if (currentlyVisible) {
      const w = pill.offsetWidth
      const h = pill.offsetHeight
      if (w > 0 && h > 0) {
        const size: PillSize = { w, h }
        // Bound cache size cleanly on long-lived pages
        if (this.pillSizeCache.size > 256) {
          this.pillSizeCache.clear()
        }
        this.pillSizeCache.set(text, size)
        return size
      }
    }
    return estimatePillSize(text)
  }

  /**
   * Strictly batched READ-then-WRITE reposition pass across all floating pills + hover tooltip.
   * Zero layout thrashing, shared per-pass style/rect caches across ancestors, and zero DOM
   * style writes for steady-state document-layer pills during root scroll.
   */
  private repositionAllFloating(): void {
    const hasHover = Boolean(this.activeHoverTarget && this.hoverPill)
    let floatingCount = 0
    for (const entry of this.tracked.values()) {
      if (entry.placement === 'floating' && entry.pillEl) floatingCount++
    }
    if (floatingCount === 0 && !hasHover) return
    if (!this.overlayHost?.isConnected) return

    const vw = this.doc.documentElement?.clientWidth || window.innerWidth
    const vh = this.doc.documentElement?.clientHeight || window.innerHeight
    if (vw <= 0 || vh <= 0) return

    // --- Phase 1: Pure READ pass (shared caches, ZERO DOM writes!) ---
    const hostRect = this.overlayHost.getBoundingClientRect()
    const styleCache = new Map<Element, CSSStyleDeclaration>()
    const rectCache = new Map<Element, DOMRect>()

    const getStyle = (el: Element): CSSStyleDeclaration => {
      let st = styleCache.get(el)
      if (!st) {
        st = getComputedStyle(el)
        styleCache.set(el, st)
      }
      return st
    }

    const getRect = (el: Element): DOMRect => {
      let r = rectCache.get(el)
      if (!r) {
        r = el.getBoundingClientRect()
        rectCache.set(el, r)
      }
      return r
    }

    interface PillWritePlan {
      readonly entry: TrackedAnnotation
      readonly visible: boolean
      readonly layer: 'doc' | 'fixed'
      readonly tx: number
      readonly ty: number
    }

    const disconnected: HTMLElement[] = []
    const writePlans: PillWritePlan[] = []

    for (const entry of this.tracked.values()) {
      if (entry.placement !== 'floating' || !entry.pillEl) continue
      if (!entry.element.isConnected) {
        disconnected.push(entry.element)
        continue
      }

      const pillSize = this.measurePillSize(entry.pillEl, entry.pillText, entry.lastVisible)
      const geom = inspectAnchorGeometry(this.doc, entry.element, vw, vh, getStyle, getRect)

      if (!geom.visible) {
        writePlans.push({
          entry,
          visible: false,
          layer: entry.lastLayer,
          tx: entry.lastTx,
          ty: entry.lastTy,
        })
        continue
      }

      const placement = computePillPlacement({
        anchorRect: geom.anchorRect,
        clipRect: geom.clipRect,
        scrollClipRect: geom.scrollClipRect,
        viewportWidth: vw,
        viewportHeight: vh,
        pillWidth: pillSize.w,
        pillHeight: pillSize.h,
      })

      if (!placement.visible) {
        writePlans.push({
          entry,
          visible: false,
          layer: entry.lastLayer,
          tx: entry.lastTx,
          ty: entry.lastTy,
        })
        continue
      }

      const occluded = isAnchorOccluded(
        this.doc,
        entry.element,
        placement.visibleAnchorRect,
        vw,
        vh,
        OVERLAY_ATTR,
        getStyle
      )

      if (occluded) {
        writePlans.push({
          entry,
          visible: false,
          layer: entry.lastLayer,
          tx: entry.lastTx,
          ty: entry.lastTy,
        })
        continue
      }

      const tx =
        geom.layer === 'fixed'
          ? Math.round(placement.x)
          : Math.round(placement.x - hostRect.left)
      const ty =
        geom.layer === 'fixed'
          ? Math.round(placement.y)
          : Math.round(placement.y - hostRect.top)

      writePlans.push({
        entry,
        visible: true,
        layer: geom.layer,
        tx,
        ty,
      })
    }

    // Hover pill computation in the same batched READ pass
    let hoverPlan: { visible: boolean; tx: number; ty: number; clearTarget: boolean } | null = null
    if (this.activeHoverTarget && this.hoverPill) {
      if (!this.activeHoverTarget.isConnected) {
        hoverPlan = { visible: false, tx: 0, ty: 0, clearTarget: true }
      } else {
        const hoverText = this.hoverPill.textContent ?? ''
        const hoverSize = this.measurePillSize(
          this.hoverPill,
          hoverText,
          this.hoverPill.style.display !== 'none'
        )
        const geom = inspectAnchorGeometry(
          this.doc,
          this.activeHoverTarget,
          vw,
          vh,
          getStyle,
          getRect
        )
        if (!geom.visible) {
          hoverPlan = { visible: false, tx: 0, ty: 0, clearTarget: false }
        } else {
          const placement = computePillPlacement({
            anchorRect: geom.anchorRect,
            clipRect: geom.clipRect,
            scrollClipRect: geom.scrollClipRect,
            viewportWidth: vw,
            viewportHeight: vh,
            pillWidth: hoverSize.w,
            pillHeight: hoverSize.h,
          })
          if (
            !placement.visible ||
            isAnchorOccluded(
              this.doc,
              this.activeHoverTarget,
              placement.visibleAnchorRect,
              vw,
              vh,
              OVERLAY_ATTR,
              getStyle
            )
          ) {
            hoverPlan = { visible: false, tx: 0, ty: 0, clearTarget: false }
          } else {
            hoverPlan = {
              visible: true,
              tx: Math.round(placement.x),
              ty: Math.round(placement.y),
              clearTarget: false,
            }
          }
        }
      }
    }

    // --- Phase 2: Pure WRITE pass (only mutate changed properties!) ---
    for (let i = 0; i < disconnected.length; i++) {
      this.removeEntry(disconnected[i]!)
    }

    let remainingFloating = 0
    for (let i = 0; i < writePlans.length; i++) {
      const plan = writePlans[i]!
      const { entry } = plan
      const pill = entry.pillEl
      if (!pill) continue
      remainingFloating++

      if (!plan.visible) {
        if (entry.lastVisible) {
          pill.style.display = 'none'
          entry.lastVisible = false
        }
        continue
      }

      if (entry.lastLayer !== plan.layer) {
        pill.classList.toggle('cm-pill--fixed', plan.layer === 'fixed')
        entry.lastLayer = plan.layer
      }
      if (!entry.lastVisible) {
        pill.style.display = ''
        entry.lastVisible = true
      }
      if (entry.lastTx !== plan.tx || entry.lastTy !== plan.ty) {
        pill.style.transform = `translate3d(${plan.tx}px, ${plan.ty}px, 0)`
        entry.lastTx = plan.tx
        entry.lastTy = plan.ty
      }
    }

    if (hoverPlan && this.hoverPill) {
      if (hoverPlan.clearTarget) {
        this.hideHoverPill()
      } else if (!hoverPlan.visible) {
        this.hoverPill.removeAttribute('data-visible')
        this.hoverPill.style.display = 'none'
      } else {
        this.hoverPill.style.display = ''
        this.hoverPill.style.transform = `translate3d(${hoverPlan.tx}px, ${hoverPlan.ty}px, 0)`
        this.hoverPill.setAttribute('data-visible', 'true')
      }
    }

    if (remainingFloating === 0) {
      this.syncResizeObserver([])
      if (!this.activeHoverTarget) {
        this.unbindScrollListeners()
      }
    }
  }

  private clearInlineAttrs(el: HTMLElement): void {
    el.removeAttribute(COST_ATTR)
    el.removeAttribute(MODE_ATTR)
    el.removeAttribute(VISUAL_ATTR)
    el.removeAttribute(HOVER_ATTR)
    el.style.removeProperty('--cm-fs')
    el.style.removeProperty('--cm-lh')
  }

  private removeEntry(el: HTMLElement): void {
    const existing = this.tracked.get(el)
    if (!existing) return
    this.clearInlineAttrs(el)
    existing.pillEl?.remove()
    this.tracked.delete(el)
  }

  pruneDisconnected(): number {
    let removed = 0
    for (const el of Array.from(this.tracked.keys())) {
      if (!el.isConnected) {
        this.removeEntry(el)
        removed++
      }
    }
    return removed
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

    // --- Phase 1: Batched READ (compute Time Costs, measure cramped/font-size with shared caches) ---
    interface PlannedUpdate {
      readonly element: HTMLElement
      readonly price: PurchasePrice
      readonly alternativePrice?: PurchasePrice
      readonly timeCost: TimeCost
      readonly placement: 'inline' | 'floating' | 'hover'
      readonly formatted: string
      readonly fontSize: string | null
      readonly lineHeight: string | null
    }

    const plans: PlannedUpdate[] = []
    const styleCache = new Map<Element, CSSStyleDeclaration>()
    const rectCache = new Map<Element, DOMRect>()

    const getStyle = (el: Element): CSSStyleDeclaration => {
      let st = styleCache.get(el)
      if (!st) {
        st = getComputedStyle(el)
        styleCache.set(el, st)
      }
      return st
    }

    const getRect = (el: Element): DOMRect => {
      let r = rectCache.get(el)
      if (!r) {
        r = el.getBoundingClientRect()
        rectCache.set(el, r)
      }
      return r
    }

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

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i]!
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
        const cramped = isCrampedContainer(el, getStyle, getRect)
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

      // Preserve the original font-size & line-height before [mode="replace"] zeroes font-size;
      // never overwrite them with the 0px computed size on subsequent MutationObserver flushes!
      let fontSize: string | null = null
      let lineHeight: string | null = null
      if (placement === 'inline' && settings.displayMode === 'replace') {
        if (existing?.originalFontSize) {
          fontSize = existing.originalFontSize
          lineHeight = existing.originalLineHeight
        } else if (el.getAttribute(MODE_ATTR) === 'replace') {
          fontSize = el.style.getPropertyValue('--cm-fs') || null
          lineHeight = el.style.getPropertyValue('--cm-lh') || null
        } else if (typeof getComputedStyle === 'function') {
          const st = getStyle(el)
          if (st.fontSize && Number.parseFloat(st.fontSize) > 0) {
            fontSize = st.fontSize
          }
          if (st.lineHeight && st.lineHeight !== 'normal') {
            lineHeight = st.lineHeight
          }
        }
      }

      plans.push({
        element: el,
        price: target.price,
        ...(target.alternativePrice ? { alternativePrice: target.alternativePrice } : {}),
        timeCost,
        placement,
        formatted,
        fontSize,
        lineHeight,
      })
    }

    // --- Phase 2: Prune stale / removed annotations (no orphans invariant) ---
    for (const el of Array.from(this.tracked.keys())) {
      if (!el.isConnected || !activeSet.has(el)) {
        this.removeEntry(el)
      }
    }

    // --- Phase 3: Batched WRITE (create/update inline attrs & floating pill DOM nodes without reads!) ---
    const floatingElements: HTMLElement[] = []
    let hasHover = false

    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i]!
      const prev = this.tracked.get(plan.element)

      if (plan.placement === 'inline') {
        prev?.pillEl?.remove()
        plan.element.removeAttribute(HOVER_ATTR)

        if (plan.fontSize) {
          plan.element.style.setProperty('--cm-fs', plan.fontSize)
        } else {
          plan.element.style.removeProperty('--cm-fs')
        }
        if (plan.lineHeight) {
          plan.element.style.setProperty('--cm-lh', plan.lineHeight)
        } else {
          plan.element.style.removeProperty('--cm-lh')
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
          ...(plan.alternativePrice ? { alternativePrice: plan.alternativePrice } : {}),
          timeCost: plan.timeCost,
          placement: 'inline',
          pillEl: null,
          pillText: '',
          originalFontSize: plan.fontSize,
          originalLineHeight: plan.lineHeight,
          lastVisible: false,
          lastLayer: 'doc',
          lastTx: Number.NaN,
          lastTy: Number.NaN,
        })
      } else if (plan.placement === 'hover') {
        hasHover = true
        prev?.pillEl?.remove()
        this.clearInlineAttrs(plan.element)
        if (plan.element.getAttribute(HOVER_ATTR) !== plan.formatted) {
          plan.element.setAttribute(HOVER_ATTR, plan.formatted)
        }

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          ...(plan.alternativePrice ? { alternativePrice: plan.alternativePrice } : {}),
          timeCost: plan.timeCost,
          placement: 'hover',
          pillEl: null,
          pillText: '',
          originalFontSize: null,
          originalLineHeight: null,
          lastVisible: false,
          lastLayer: 'doc',
          lastTx: Number.NaN,
          lastTy: Number.NaN,
        })
      } else {
        floatingElements.push(plan.element)
        this.clearInlineAttrs(plan.element)
        const shadow = this.ensureOverlay()
        let pill = prev?.pillEl ?? null
        let isNewPill = false
        if (!pill || !pill.isConnected) {
          pill = this.doc.createElement('span')
          pill.className = 'cm-pill'
          shadow.appendChild(pill)
          isNewPill = true
        }
        if (pill.textContent !== plan.formatted) {
          pill.textContent = plan.formatted
        }

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          ...(plan.alternativePrice ? { alternativePrice: plan.alternativePrice } : {}),
          timeCost: plan.timeCost,
          placement: 'floating',
          pillEl: pill,
          pillText: plan.formatted,
          originalFontSize: null,
          originalLineHeight: null,
          // Keep newly created pills un-hidden during this tick so Phase 4 can measure exact offsetWidth once
          lastVisible: isNewPill ? true : (prev?.lastVisible ?? true),
          lastLayer: isNewPill ? 'doc' : (prev?.lastLayer ?? 'doc'),
          lastTx: isNewPill ? Number.NaN : (prev?.lastTx ?? Number.NaN),
          lastTy: isNewPill ? Number.NaN : (prev?.lastTy ?? Number.NaN),
        })
      }
    }

    if (hasHover) {
      this.bindHoverListeners()
    } else {
      this.unbindHoverListeners()
      this.hideHoverPill()
    }

    if (floatingElements.length > 0) {
      this.bindScrollListeners()
      this.syncResizeObserver(floatingElements)
      // --- Phase 4: Single batched READ-then-WRITE positioning pass for all floating pills ---
      this.repositionAllFloating()
    } else {
      this.syncResizeObserver([])
      if (!this.activeHoverTarget) {
        this.unbindScrollListeners()
      }
    }
  }

  /** Removes every Cost Annotation cleanly (zero orphans, zero DOM residue). */
  clearAll(): void {
    for (const el of Array.from(this.tracked.keys())) {
      this.removeEntry(el)
    }
    this.activeHoverTarget = null
    if (this.hoverPill) {
      this.hoverPill.removeAttribute('data-visible')
      this.hoverPill.style.display = 'none'
    }
    this.unbindHoverListeners()
    this.unbindScrollListeners()
    this.syncResizeObserver([])
    if (this.repositionRafId !== null) {
      cancelAnimationFrame(this.repositionRafId)
      this.repositionRafId = null
    }
    this.repositionMicrotaskQueued = false
  }

  destroy(): void {
    this.destroyed = true
    this.clearAll()
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    this.overlayHost?.remove()
    this.overlayHost = null
    this.shadowRoot = null
    this.hoverPill = null
    this.styleEl?.remove()
    this.styleEl = null
  }
}
