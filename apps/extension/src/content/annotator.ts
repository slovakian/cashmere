import {
  buildPageExchangeRates,
  calculateTimeCost,
  formatCostAnnotation,
  selectBestPriceForTimeCost,
  type CashmereSettings,
  type DualCurrencyPair,
  type PurchasePrice,
  type TightSpaceBehavior,
  type TimeCost,
} from '@cashmere/shared'
import {
  computePillPlacement,
  createContentCollisionChecker,
  inspectAnchorGeometry,
  isAnchorOccluded,
  isInlineSentencePrice,
  type PlacementSide,
  type Rect,
} from './floating-layout.ts'
import type { DetectedPriceTarget } from './price-scanner.ts'

const STYLE_TAG_ATTR = 'data-cashmere-style'
const OVERLAY_ATTR = 'data-cashmere-overlay'
const EXTENSION_ROOT_ATTR = 'data-extension-root'
const COST_ATTR = 'data-cashmere-cost'
const MODE_ATTR = 'data-cashmere-mode'
const VISUAL_ATTR = 'data-cashmere-visual'
const HOVER_ATTR = 'data-cashmere-hover'
const HOVER_CUE_ATTR = 'data-cashmere-hover-cue'

const HOVER_SIDE_ORDER: readonly PlacementSide[] = ['top', 'bottom', 'right', 'left']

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
[${HOVER_ATTR}][${HOVER_CUE_ATTR}="true"] {
  text-decoration-line: underline;
  text-decoration-style: dotted;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  text-decoration-color: color-mix(in srgb, currentColor 42%, transparent);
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

type FloatingPillDisplayState =
  | { readonly kind: 'pending_measure' }
  | { readonly kind: 'hidden' }
  | { readonly kind: 'crowded_hover' }
  | {
      readonly kind: 'visible'
      readonly layer: 'doc' | 'fixed'
      readonly tx: number
      readonly ty: number
    }

interface BaseTrackedAnnotation {
  readonly element: HTMLElement
  readonly price: PurchasePrice
  readonly alternativePrice?: PurchasePrice
  readonly timeCost: TimeCost
}

interface InlineTrackedAnnotation extends BaseTrackedAnnotation {
  readonly placement: 'inline'
  readonly originalFontSize: string | null
  readonly originalLineHeight: string | null
}

interface HoverTrackedAnnotation extends BaseTrackedAnnotation {
  readonly placement: 'hover'
  readonly hoverText: string
  readonly hoverCue: boolean
}

interface FloatingTrackedAnnotation extends BaseTrackedAnnotation {
  readonly placement: 'floating'
  readonly pillEl: HTMLSpanElement
  readonly pillText: string
  /** Current CSS layer class applied to `pillEl` (`'fixed'` iff `.cm-pill--fixed` is set). */
  domLayer: 'doc' | 'fixed'
  display: FloatingPillDisplayState
}

type TrackedAnnotation =
  | InlineTrackedAnnotation
  | HoverTrackedAnnotation
  | FloatingTrackedAnnotation

type HoverOverlayState =
  | { readonly kind: 'closed' }
  | { readonly kind: 'open'; readonly target: HTMLElement; text: string }

type RepositionSchedule =
  | { readonly kind: 'idle' }
  | { readonly kind: 'microtask'; readonly token: number }
  | { readonly kind: 'raf'; readonly rafId: number; readonly token: number }

type AnnotatorLifecycle = 'active' | 'destroyed'

interface PillSize {
  readonly w: number
  readonly h: number
}

export interface ApplyTargetsOptions {
  /** When true, only adds/updates targets from newly inserted subtrees without pruning unrelated entries. */
  readonly incremental?: boolean
  /** Nodes newly added to the DOM in the current microtask (not yet painted by the browser -> 0 CLS inline). */
  readonly unpaintedRoots?: ReadonlySet<Node>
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

function isNodeInUnpaintedSet(el: HTMLElement, unpaintedRoots?: ReadonlySet<Node>): boolean {
  if (!unpaintedRoots || unpaintedRoots.size === 0) return false
  let cur: Node | null = el
  let steps = 0
  while (cur && steps < 40) {
    if (unpaintedRoots.has(cur)) return true
    if (cur.parentNode) {
      cur = cur.parentNode
    } else if (typeof ShadowRoot !== 'undefined' && cur instanceof ShadowRoot) {
      cur = cur.host
    } else {
      break
    }
    steps++
  }
  return false
}

/**
 * Measures whether an element sits inside a cramped / clipping / shift-sensitive container
 * (or already owns a site `::after` pseudo-element) where appending inline `::after` text
 * could clip, break author UI, or shift surrounding layout (ADR 0003).
 *
 * Open Shadow DOM elements are NO LONGER blanket-rejected because Cashmere adopts its
 * inline stylesheet into open ShadowRoots cleanly without mutating component children.
 *
 * Called ONLY in the batched READ phase before any DOM writes (zero layout thrashing).
 */
export function isCrampedContainer(
  el: HTMLElement,
  getStyle?: (node: Element) => CSSStyleDeclaration,
  getRect?: (node: Element) => DOMRect
): boolean {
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

  // Check up to 3 enclosing ancestors for tight horizontal clipping containers.
  // Normal wrapping paragraphs inside an `overflow-x: hidden` page wrapper do NOT clip
  // horizontally; only treat an ancestor as clipping when wrapping is actually disabled
  // (nowrap/pre, text-overflow: ellipsis, or non-wrapping flex/grid).
  let anc: HTMLElement | null = el.parentElement
  for (let depth = 0; anc && depth < 3; depth++, anc = anc.parentElement) {
    if (anc.tagName === 'BODY' || anc.tagName === 'HTML') break
    const ancStyle = readStyle(anc)
    if (ancStyle.display === 'inline') continue

    const ancPreventsWrap =
      ancStyle.whiteSpace === 'nowrap' ||
      ancStyle.whiteSpace === 'pre' ||
      style.whiteSpace === 'nowrap' ||
      style.whiteSpace === 'pre' ||
      ancStyle.textOverflow === 'ellipsis' ||
      ((ancStyle.display === 'flex' || ancStyle.display === 'inline-flex') &&
        ancStyle.flexWrap === 'nowrap') ||
      ancStyle.display === 'grid' ||
      ancStyle.display === 'inline-grid'

    const ancClips =
      ancStyle.textOverflow === 'ellipsis' ||
      ((ancStyle.overflowX === 'hidden' || ancStyle.overflowX === 'clip') && ancPreventsWrap)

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
 *   0 framework text-node mutations, 0 CLS) in both Light DOM and open Shadow DOM.
 * - Configurable tight-space / crowded fallback (`hover`, `floating`, `hide`) for cramped
 *   containers, author `::after`, already-painted late nodes, and crowded floating badges.
 * - Collision-aware dual-layer top-level Shadow DOM overlay that never covers adjacent text,
 *   logos, icons, buttons, or other floating pills.
 */
export class CostAnnotator {
  private lifecycle: AnnotatorLifecycle = 'active'
  private styleEl: HTMLStyleElement | null = null
  private sharedInlineSheet: CSSStyleSheet | null = null
  private adoptedShadowRoots = new Set<ShadowRoot>()
  private fallbackShadowStyles = new Set<HTMLStyleElement>()
  private overlayHost: HTMLDivElement | null = null
  private shadowRoot: ShadowRoot | null = null
  private hoverPill: HTMLSpanElement | null = null
  private hoverState: HoverOverlayState = { kind: 'closed' }
  private tracked = new Map<HTMLElement, TrackedAnnotation>()
  private pillSizeCache = new Map<string, PillSize>()
  private currentTightSpaceBehavior: TightSpaceBehavior = 'hover'

  private repositionSchedule: RepositionSchedule = { kind: 'idle' }
  private repositionToken = 0
  private hoverListenersBound = false
  private scrollListenersBound = false
  private resizeObserver: ResizeObserver | null = null
  private attrObserver: MutationObserver | null = null
  private observedResizeTargets = new Set<Element>()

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

  private collectConnectedFloatingElements(): HTMLElement[] {
    const floatingElements: HTMLElement[] = []
    for (const entry of this.tracked.values()) {
      if (entry.placement === 'floating' && entry.element.isConnected) {
        floatingElements.push(entry.element)
      }
    }
    return floatingElements
  }

  private hasHoverTargets(): boolean {
    for (const entry of this.tracked.values()) {
      if (
        entry.placement === 'hover' ||
        (entry.placement === 'floating' && entry.display.kind === 'crowded_hover')
      ) {
        return true
      }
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
    if (this.lifecycle === 'destroyed') return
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

  /**
   * Ensures inline/hover-cue CSS rules reach `el`, including inside open Shadow DOM
   * web components (e.g. Klarna, Afterpay, Shop Pay, Shopify custom elements) via
   * zero-DOM-mutation `adoptedStyleSheets` (with `<style>` fallback when unsupported).
   */
  private ensureStyleForElement(el: HTMLElement): void {
    this.ensureStyleInjected()
    if (this.lifecycle === 'destroyed') return
    if (typeof ShadowRoot === 'undefined') return
    const root = el.getRootNode()
    if (!(root instanceof ShadowRoot) || root === this.shadowRoot) return
    if (this.adoptedShadowRoots.has(root)) return

    // Prefer adoptedStyleSheets so zero child nodes are added to foreign web components
    try {
      if (!this.sharedInlineSheet && typeof CSSStyleSheet === 'function') {
        const sheet = new CSSStyleSheet()
        if (typeof sheet.replaceSync === 'function') {
          sheet.replaceSync(INLINE_STYLESHEET)
          this.sharedInlineSheet = sheet
        }
      }
      if (this.sharedInlineSheet && Array.isArray(root.adoptedStyleSheets)) {
        if (!root.adoptedStyleSheets.includes(this.sharedInlineSheet)) {
          root.adoptedStyleSheets = [...root.adoptedStyleSheets, this.sharedInlineSheet]
        }
        this.adoptedShadowRoots.add(root)
        return
      }
    } catch {
      // Fall back to a scoped <style> tag below
    }

    const existing = root.querySelector<HTMLStyleElement>(`style[${STYLE_TAG_ATTR}]`)
    if (existing) {
      this.fallbackShadowStyles.add(existing)
      this.adoptedShadowRoots.add(root)
      return
    }
    const style = this.doc.createElement('style')
    style.setAttribute(STYLE_TAG_ATTR, 'true')
    style.textContent = INLINE_STYLESHEET
    root.appendChild(style)
    this.fallbackShadowStyles.add(style)
    this.adoptedShadowRoots.add(root)
  }

  private clearShadowStyles(): void {
    if (this.sharedInlineSheet) {
      for (const root of this.adoptedShadowRoots) {
        try {
          if (Array.isArray(root.adoptedStyleSheets)) {
            root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
              (s) => s !== this.sharedInlineSheet
            )
          }
        } catch {
          // Ignore detached shadow roots
        }
      }
    }
    for (const style of this.fallbackShadowStyles) {
      style.remove()
    }
    this.fallbackShadowStyles.clear()
    this.adoptedShadowRoots.clear()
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
    if (this.hoverListenersBound || this.lifecycle === 'destroyed') return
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
    if (this.scrollListenersBound || this.lifecycle === 'destroyed') return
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
        if (this.lifecycle === 'destroyed') return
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
    if (this.lifecycle === 'destroyed' || floatingElements.length === 0) {
      if (this.resizeObserver) {
        this.resizeObserver.disconnect()
        this.observedResizeTargets.clear()
      }
      return
    }
    if (typeof ResizeObserver === 'undefined') return
    if (!this.resizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.lifecycle === 'destroyed') return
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

  /**
   * Derives all DOM event listeners and observer attachments from ground-truth
   * tracked annotations + active hover overlay state so listener flags never drift.
   */
  private syncSubscriptions(): void {
    if (this.lifecycle === 'destroyed') {
      this.unbindHoverListeners()
      this.unbindScrollListeners()
      this.syncResizeObserver([])
      return
    }

    const floatingElements = this.collectConnectedFloatingElements()
    const needsHover = this.hasHoverTargets()

    if (needsHover) {
      this.bindHoverListeners()
    } else {
      this.unbindHoverListeners()
      if (this.hoverState.kind === 'open') {
        this.closeHoverOverlayDomOnly()
      }
    }

    if (floatingElements.length > 0 || this.hoverState.kind === 'open') {
      this.bindScrollListeners()
    } else {
      this.unbindScrollListeners()
    }

    this.syncResizeObserver(floatingElements)
  }

  private closeHoverOverlayDomOnly(): void {
    this.hoverState = { kind: 'closed' }
    if (this.hoverPill) {
      this.hoverPill.removeAttribute('data-visible')
      this.hoverPill.style.display = 'none'
    }
  }

  private hideHoverPill(): void {
    this.closeHoverOverlayDomOnly()
    this.syncSubscriptions()
  }

  /**
   * Ensures an open hover tooltip remains valid and text-accurate across
   * placement transitions (e.g. hover -> inline/floating) and live wage updates.
   */
  private syncActiveHoverTarget(): void {
    if (this.hoverState.kind !== 'open') return
    const { target } = this.hoverState
    const liveText = target.isConnected ? target.getAttribute(HOVER_ATTR) : null
    if (!liveText) {
      this.closeHoverOverlayDomOnly()
      return
    }
    if (this.hoverState.text !== liveText) {
      this.hoverState.text = liveText
      if (this.hoverPill && this.hoverPill.textContent !== liveText) {
        this.hoverPill.textContent = liveText
      }
    }
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.lifecycle === 'destroyed') return
    if (event.key === 'Escape' && this.hoverState.kind === 'open') {
      this.hideHoverPill()
    }
  }

  private findHoverAnchorFromEvent(event: Event): HTMLElement | null {
    // Use composedPath() so hover targets inside open Shadow DOM components resolve cleanly
    if (typeof event.composedPath === 'function') {
      const path = event.composedPath()
      for (let i = 0; i < path.length; i++) {
        const node = path[i]
        if (node instanceof HTMLElement && node.hasAttribute(HOVER_ATTR)) {
          return node
        }
      }
    }
    const target = event.target
    if (target instanceof Element) {
      return target.closest<HTMLElement>(`[${HOVER_ATTR}]`)
    }
    return null
  }

  private handlePointerOver = (event: Event): void => {
    if (this.lifecycle === 'destroyed') return
    const hostEl = this.findHoverAnchorFromEvent(event)
    if (!hostEl) return
    const text = hostEl.getAttribute(HOVER_ATTR)
    if (!text) return
    this.ensureOverlay()
    if (!this.hoverPill) return
    this.hoverState = { kind: 'open', target: hostEl, text }
    if (this.hoverPill.textContent !== text) {
      this.hoverPill.textContent = text
    }
    this.hoverPill.style.display = ''
    this.syncSubscriptions()
    this.repositionAllFloating()
  }

  private handlePointerOut = (event: Event): void => {
    if (this.lifecycle === 'destroyed') return
    if (this.hoverState.kind !== 'open' || !this.hoverPill) return
    const related = (event as PointerEvent).relatedTarget
    if (related instanceof Node && this.hoverState.target.contains(related)) return
    this.hideHoverPill()
  }

  private cancelScheduledReposition(): void {
    this.repositionToken++
    if (this.repositionSchedule.kind === 'raf') {
      cancelAnimationFrame(this.repositionSchedule.rafId)
    }
    this.repositionSchedule = { kind: 'idle' }
  }

  /**
   * Coalesces scroll events via queueMicrotask so nested-scroll / sticky / visibility
   * updates execute in step 1 of the browser rendering pipeline — guaranteed BEFORE Paint
   * of the EXACT SAME frame (eliminating the classic 1-frame scroll-rAF lag).
   */
  private scheduleRepositionSync = (): void => {
    if (this.lifecycle === 'destroyed') return
    if (this.repositionSchedule.kind === 'microtask') return
    // Promote any lower-priority rAF to pre-paint microtask without leaving duplicate handles
    if (this.repositionSchedule.kind === 'raf') {
      cancelAnimationFrame(this.repositionSchedule.rafId)
    }
    const token = ++this.repositionToken
    this.repositionSchedule = { kind: 'microtask', token }
    queueMicrotask(() => {
      if (
        this.lifecycle === 'destroyed' ||
        this.repositionSchedule.kind !== 'microtask' ||
        this.repositionSchedule.token !== token
      ) {
        return
      }
      this.repositionSchedule = { kind: 'idle' }
      this.repositionAllFloating()
    })
  }

  /**
   * Coalesces ResizeObserver / resize / transitionend updates into the next animation frame
   * (prevents ResizeObserver loop warnings while keeping layout shifts tightly tracked).
   */
  private scheduleRepositionFrame = (): void => {
    if (this.lifecycle === 'destroyed') return
    if (this.repositionSchedule.kind !== 'idle') return
    const token = ++this.repositionToken
    const rafId = requestAnimationFrame(() => {
      if (
        this.lifecycle === 'destroyed' ||
        this.repositionSchedule.kind !== 'raf' ||
        this.repositionSchedule.token !== token
      ) {
        return
      }
      this.repositionSchedule = { kind: 'idle' }
      this.repositionAllFloating()
    })
    this.repositionSchedule = { kind: 'raf', rafId, token }
  }

  /** Public hook for BFcache restore (`pageshow`) or external layout invalidations. */
  repositionFloating(): void {
    if (this.lifecycle === 'destroyed') return
    if (this.hasFloatingPills() || this.hoverState.kind === 'open') {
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
   * Zero layout thrashing, shared per-pass style/rect/Range caches, collision-free slot
   * selection (never covering text/logos/buttons/other pills), and automatic crowded fallback
   * according to `settings.tightSpaceBehavior` (`hover` / `floating` / `hide`).
   */
  private repositionAllFloating(): void {
    if (this.lifecycle === 'destroyed') return
    // Any direct reposition supersedes already-queued microtask/rAF work
    this.cancelScheduledReposition()
    this.syncActiveHoverTarget()

    const hasHover = this.hoverState.kind === 'open' && Boolean(this.hoverPill)
    let floatingCount = 0
    for (const entry of this.tracked.values()) {
      if (entry.placement === 'floating') floatingCount++
    }
    if (floatingCount === 0 && !hasHover) {
      this.syncSubscriptions()
      return
    }
    if (!this.overlayHost?.isConnected) return

    const vw = this.doc.documentElement?.clientWidth || window.innerWidth
    const vh = this.doc.documentElement?.clientHeight || window.innerHeight
    if (vw <= 0 || vh <= 0) return

    // --- Phase 1: Pure READ pass (shared caches, ZERO DOM writes!) ---
    const hostRect = this.overlayHost.getBoundingClientRect()
    const styleCache = new Map<Element, CSSStyleDeclaration>()
    const rectCache = new Map<Element, DOMRect>()
    const sharedRange = typeof this.doc.createRange === 'function' ? this.doc.createRange() : null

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
      readonly entry: FloatingTrackedAnnotation
      readonly nextDisplay: Exclude<FloatingPillDisplayState, { kind: 'pending_measure' }>
    }

    const disconnected: HTMLElement[] = []
    const writePlans: PillWritePlan[] = []
    const occupiedPillRects: Rect[] = []

    for (const entry of this.tracked.values()) {
      if (entry.placement !== 'floating') continue
      if (!entry.element.isConnected) {
        disconnected.push(entry.element)
        continue
      }

      const currentlyVisible =
        entry.display.kind === 'pending_measure' || entry.display.kind === 'visible'
      const pillSize = this.measurePillSize(entry.pillEl, entry.pillText, currentlyVisible)
      const geom = inspectAnchorGeometry(
        this.doc,
        entry.element,
        vw,
        vh,
        getStyle,
        getRect,
        sharedRange
      )

      if (!geom.visible) {
        writePlans.push({ entry, nextDisplay: { kind: 'hidden' } })
        continue
      }

      const inlineSentence = isInlineSentencePrice(entry.element, getStyle)
      const allowVerticalFallback =
        !inlineSentence || this.currentTightSpaceBehavior === 'floating'

      const isSlotClear = createContentCollisionChecker(
        this.doc,
        entry.element,
        vw,
        vh,
        OVERLAY_ATTR,
        occupiedPillRects,
        getStyle,
        getRect,
        sharedRange
      )

      const placement = computePillPlacement({
        anchorRect: geom.anchorRect,
        clipRect: geom.clipRect,
        scrollClipRect: geom.scrollClipRect,
        viewportWidth: vw,
        viewportHeight: vh,
        pillWidth: pillSize.w,
        pillHeight: pillSize.h,
        isSlotClear,
        allowVerticalFallback,
      })

      if (!placement.visible) {
        let crowdedHover = false
        if (
          placement.reason === 'crowded' &&
          placement.visibleAnchorRect &&
          this.currentTightSpaceBehavior !== 'hide'
        ) {
          const occluded = isAnchorOccluded(
            this.doc,
            entry.element,
            placement.visibleAnchorRect,
            vw,
            vh,
            OVERLAY_ATTR,
            getStyle
          )
          crowdedHover = !occluded
        }

        writePlans.push({
          entry,
          nextDisplay: crowdedHover ? { kind: 'crowded_hover' } : { kind: 'hidden' },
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
        writePlans.push({ entry, nextDisplay: { kind: 'hidden' } })
        continue
      }

      occupiedPillRects.push(placement.pillRect)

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
        nextDisplay: { kind: 'visible', layer: geom.layer, tx, ty },
      })
    }

    // Hover pill computation in the same batched READ pass:
    // Prefer above -> below -> right -> left in clear space first, falling back to
    // unobstructed-from-anchor viewport placement so explicit user hover always works.
    let hoverPlan: { visible: boolean; tx: number; ty: number; clearTarget: boolean } | null = null
    if (this.hoverState.kind === 'open' && this.hoverPill) {
      const activeTarget = this.hoverState.target
      if (!activeTarget.isConnected || !activeTarget.hasAttribute(HOVER_ATTR)) {
        hoverPlan = { visible: false, tx: 0, ty: 0, clearTarget: true }
      } else {
        const hoverText = this.hoverState.text
        const hoverSize = this.measurePillSize(
          this.hoverPill,
          hoverText,
          this.hoverPill.style.display !== 'none'
        )
        const geom = inspectAnchorGeometry(
          this.doc,
          activeTarget,
          vw,
          vh,
          getStyle,
          getRect,
          sharedRange
        )
        if (!geom.visible) {
          hoverPlan = { visible: false, tx: 0, ty: 0, clearTarget: false }
        } else {
          const isHoverSlotClear = createContentCollisionChecker(
            this.doc,
            activeTarget,
            vw,
            vh,
            OVERLAY_ATTR,
            occupiedPillRects,
            getStyle,
            getRect,
            sharedRange
          )
          let placement = computePillPlacement({
            anchorRect: geom.anchorRect,
            clipRect: geom.clipRect,
            scrollClipRect: geom.scrollClipRect,
            viewportWidth: vw,
            viewportHeight: vh,
            pillWidth: hoverSize.w,
            pillHeight: hoverSize.h,
            sideOrder: HOVER_SIDE_ORDER,
            isSlotClear: isHoverSlotClear,
          })
          // If every surrounding side has text (e.g. hovering mid-paragraph), still show the
          // transient tooltip above/beside the hovered price without covering the price itself.
          if (!placement.visible && placement.reason === 'crowded') {
            placement = computePillPlacement({
              anchorRect: geom.anchorRect,
              clipRect: geom.clipRect,
              scrollClipRect: geom.scrollClipRect,
              viewportWidth: vw,
              viewportHeight: vh,
              pillWidth: hoverSize.w,
              pillHeight: hoverSize.h,
              sideOrder: HOVER_SIDE_ORDER,
            })
          }

          if (
            !placement.visible ||
            isAnchorOccluded(
              this.doc,
              activeTarget,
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

    for (let i = 0; i < writePlans.length; i++) {
      const { entry, nextDisplay } = writePlans[i]!
      const prevDisplay = entry.display
      const pill = entry.pillEl

      if (nextDisplay.kind !== 'visible') {
        if (prevDisplay.kind === 'pending_measure' || prevDisplay.kind === 'visible') {
          pill.style.display = 'none'
        }
        if (nextDisplay.kind === 'crowded_hover') {
          if (prevDisplay.kind !== 'crowded_hover') {
            this.ensureStyleForElement(entry.element)
            entry.element.setAttribute(HOVER_ATTR, entry.pillText)
            entry.element.setAttribute(HOVER_CUE_ATTR, 'true')
          } else if (entry.element.getAttribute(HOVER_ATTR) !== entry.pillText) {
            entry.element.setAttribute(HOVER_ATTR, entry.pillText)
          }
        } else if (prevDisplay.kind === 'crowded_hover') {
          entry.element.removeAttribute(HOVER_ATTR)
          entry.element.removeAttribute(HOVER_CUE_ATTR)
          if (this.hoverState.kind === 'open' && this.hoverState.target === entry.element) {
            this.closeHoverOverlayDomOnly()
          }
        }
        entry.display = nextDisplay
        continue
      }

      if (prevDisplay.kind === 'crowded_hover') {
        entry.element.removeAttribute(HOVER_ATTR)
        entry.element.removeAttribute(HOVER_CUE_ATTR)
        if (this.hoverState.kind === 'open' && this.hoverState.target === entry.element) {
          this.closeHoverOverlayDomOnly()
        }
      }

      if (entry.domLayer !== nextDisplay.layer) {
        pill.classList.toggle('cm-pill--fixed', nextDisplay.layer === 'fixed')
        entry.domLayer = nextDisplay.layer
      }
      if (prevDisplay.kind !== 'visible' && prevDisplay.kind !== 'pending_measure') {
        pill.style.display = ''
      }
      if (
        prevDisplay.kind !== 'visible' ||
        prevDisplay.tx !== nextDisplay.tx ||
        prevDisplay.ty !== nextDisplay.ty
      ) {
        pill.style.transform = `translate3d(${nextDisplay.tx}px, ${nextDisplay.ty}px, 0)`
      }
      entry.display = nextDisplay
    }

    if (hoverPlan && this.hoverPill) {
      if (hoverPlan.clearTarget || this.hoverState.kind !== 'open') {
        this.closeHoverOverlayDomOnly()
      } else if (!hoverPlan.visible) {
        this.hoverPill.removeAttribute('data-visible')
        this.hoverPill.style.display = 'none'
      } else {
        this.hoverPill.style.display = ''
        this.hoverPill.style.transform = `translate3d(${hoverPlan.tx}px, ${hoverPlan.ty}px, 0)`
        this.hoverPill.setAttribute('data-visible', 'true')
      }
    }

    this.syncSubscriptions()
  }

  private clearInlineAttrs(el: HTMLElement): void {
    el.removeAttribute(COST_ATTR)
    el.removeAttribute(MODE_ATTR)
    el.removeAttribute(VISUAL_ATTR)
    el.removeAttribute(HOVER_ATTR)
    el.removeAttribute(HOVER_CUE_ATTR)
    el.style.removeProperty('--cm-fs')
    el.style.removeProperty('--cm-lh')
  }

  private removeEntry(el: HTMLElement): void {
    const existing = this.tracked.get(el)
    if (!existing) return
    if (this.hoverState.kind === 'open' && this.hoverState.target === el) {
      this.closeHoverOverlayDomOnly()
    }
    this.clearInlineAttrs(el)
    if (existing.placement === 'floating') {
      existing.pillEl.remove()
    }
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
    if (removed > 0) {
      this.syncSubscriptions()
    }
    return removed
  }

  /**
   * Batched READ-then-WRITE annotation pass.
   * Matches apps/extension/spec/annotation-lifecycle.tla.ts:
   * - `painted === false` OR node is in `unpaintedRoots` (freshly inserted before paint):
   *   renders inline pre-paint for non-cramped containers (in Light DOM & open Shadow DOM, 0 CLS).
   * - Cramped containers, author `::after`, replace on surrounding-text elements, or already-painted
   *   late nodes use `settings.tightSpaceBehavior` (`hover` with subtle cue, collision-aware `floating`,
   *   or `hide`).
   */
  applyTargets(
    targets: readonly DetectedPriceTarget[],
    settings: CashmereSettings,
    painted: boolean,
    allowInlineOnUserAction = false,
    options: ApplyTargetsOptions = {}
  ): void {
    if (this.lifecycle === 'destroyed') return
    this.currentTightSpaceBehavior = settings.tightSpaceBehavior

    if (options.incremental && targets.length === 0) {
      this.pruneDisconnected()
      return
    }

    this.ensureStyleInjected()

    const activeSet = new Set<HTMLElement>()

    // --- Phase 1: Batched READ (compute Time Costs, measure cramped/font-size with shared caches) ---
    interface PlannedUpdate {
      readonly element: HTMLElement
      readonly price: PurchasePrice
      readonly alternativePrice?: PurchasePrice
      readonly timeCost: TimeCost
      readonly placement: 'inline' | 'floating' | 'hover'
      readonly hoverCue: boolean
      readonly formatted: string
      readonly fontSize: string | null
      readonly lineHeight: string | null
    }

    const plans: PlannedUpdate[] = []
    const hiddenElements: HTMLElement[] = []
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
      const existing = this.tracked.get(el)
      const wasInline = existing?.placement === 'inline'

      let placement: 'inline' | 'floating' | 'hover' | 'hidden'
      let hoverCue = false

      if (settings.displayMode === 'hover') {
        placement = 'hover'
      } else if (settings.displayMode === 'floating') {
        placement = 'floating'
      } else {
        // Inline or Replace: check cramped container, replace-prose safety & post-paint zero-CLS guard
        const cramped = isCrampedContainer(el, getStyle, getRect)
        const cannotReplace = settings.displayMode === 'replace' && Boolean(target.hasSurroundingText)
        const isUnpainted = !painted || isNodeInUnpaintedSet(el, options.unpaintedRoots)
        const alreadyPaintedNew = !isUnpainted && !wasInline && !allowInlineOnUserAction

        if (cramped || cannotReplace || alreadyPaintedNew) {
          if (settings.tightSpaceBehavior === 'hide') {
            placement = 'hidden'
          } else if (settings.tightSpaceBehavior === 'floating') {
            placement = 'floating'
          } else {
            placement = 'hover'
            hoverCue = true
          }
        } else {
          placement = 'inline'
        }
      }

      if (placement === 'hidden') {
        hiddenElements.push(el)
        continue
      }

      activeSet.add(el)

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
        if (existing?.placement === 'inline' && existing.originalFontSize) {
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
        hoverCue,
        formatted,
        fontSize,
        lineHeight,
      })
    }

    // --- Phase 2: Prune stale / hidden / removed annotations (no orphans invariant) ---
    for (let i = 0; i < hiddenElements.length; i++) {
      this.removeEntry(hiddenElements[i]!)
    }
    if (options.incremental) {
      this.pruneDisconnected()
    } else {
      for (const el of Array.from(this.tracked.keys())) {
        if (!el.isConnected || !activeSet.has(el)) {
          this.removeEntry(el)
        }
      }
    }

    // --- Phase 3: Batched WRITE (create/update inline attrs & floating pill DOM nodes without reads!) ---
    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i]!
      const prev = this.tracked.get(plan.element)

      if (plan.placement === 'inline') {
        this.ensureStyleForElement(plan.element)
        if (prev?.placement === 'floating') {
          prev.pillEl.remove()
        }
        plan.element.removeAttribute(HOVER_ATTR)
        plan.element.removeAttribute(HOVER_CUE_ATTR)
        if (this.hoverState.kind === 'open' && this.hoverState.target === plan.element) {
          this.closeHoverOverlayDomOnly()
        }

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
          originalFontSize: plan.fontSize,
          originalLineHeight: plan.lineHeight,
        })
      } else if (plan.placement === 'hover') {
        if (plan.hoverCue) {
          this.ensureStyleForElement(plan.element)
        }
        if (prev?.placement === 'floating') {
          prev.pillEl.remove()
        }
        this.clearInlineAttrs(plan.element)
        if (plan.element.getAttribute(HOVER_ATTR) !== plan.formatted) {
          plan.element.setAttribute(HOVER_ATTR, plan.formatted)
        }
        if (plan.hoverCue) {
          plan.element.setAttribute(HOVER_CUE_ATTR, 'true')
        }

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          ...(plan.alternativePrice ? { alternativePrice: plan.alternativePrice } : {}),
          timeCost: plan.timeCost,
          placement: 'hover',
          hoverText: plan.formatted,
          hoverCue: plan.hoverCue,
        })
      } else {
        this.clearInlineAttrs(plan.element)
        if (this.hoverState.kind === 'open' && this.hoverState.target === plan.element) {
          this.closeHoverOverlayDomOnly()
        }
        const shadow = this.ensureOverlay()
        let pill = prev?.placement === 'floating' ? prev.pillEl : null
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

        const inheritedDisplay: FloatingPillDisplayState =
          !isNewPill && prev?.placement === 'floating'
            ? prev.display.kind === 'crowded_hover'
              ? { kind: 'hidden' }
              : prev.display
            : { kind: 'pending_measure' }

        this.tracked.set(plan.element, {
          element: plan.element,
          price: plan.price,
          ...(plan.alternativePrice ? { alternativePrice: plan.alternativePrice } : {}),
          timeCost: plan.timeCost,
          placement: 'floating',
          pillEl: pill,
          pillText: plan.formatted,
          domLayer: !isNewPill && prev?.placement === 'floating' ? prev.domLayer : 'doc',
          display: inheritedDisplay,
        })
      }
    }

    this.syncActiveHoverTarget()
    const hasFloating = this.hasFloatingPills()
    this.syncSubscriptions()

    if (hasFloating || this.hoverState.kind === 'open') {
      // --- Phase 4: Single batched READ-then-WRITE positioning pass for all floating pills ---
      this.repositionAllFloating()
    }
  }

  /** Removes every Cost Annotation cleanly (zero orphans, zero DOM residue). */
  clearAll(): void {
    this.cancelScheduledReposition()
    for (const el of Array.from(this.tracked.keys())) {
      this.removeEntry(el)
    }
    this.closeHoverOverlayDomOnly()
    this.clearShadowStyles()
    this.syncSubscriptions()
  }

  destroy(): void {
    if (this.lifecycle === 'destroyed') return
    this.lifecycle = 'destroyed'
    this.clearAll()
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    this.overlayHost?.remove()
    this.overlayHost = null
    this.shadowRoot = null
    this.hoverPill = null
    this.styleEl?.remove()
    this.styleEl = null
    this.sharedInlineSheet = null
  }
}
