export interface Rect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface PillPlacementInput {
  readonly anchorRect: Rect
  readonly clipRect: Rect
  /** Tightest scrollable ancestor clip rect (or viewport when no scroll ancestor). */
  readonly scrollClipRect: Rect
  readonly viewportWidth: number
  readonly viewportHeight: number
  readonly pillWidth: number
  readonly pillHeight: number
  readonly edgePad?: number
  readonly gap?: number
}

export type PillPlacementResult =
  | {
      readonly visible: true
      readonly x: number
      readonly y: number
      readonly side: 'right' | 'left' | 'top' | 'bottom'
      readonly visibleAnchorRect: Rect
    }
  | {
      readonly visible: false
      readonly side: 'hidden'
    }

const DEFAULT_EDGE_PAD = 4
const DEFAULT_GAP = 6

/**
 * Parses the alpha channel `[0, 1]` of a computed CSS `background-color` string.
 * Handles `transparent`, `rgb(r, g, b)`, `rgba(r, g, b, a)`, space-separated
 * CSS Color 4 (`rgb(r g b / a)`, `oklch(l c h / a)`, `color(srgb r g b / a)`),
 * and hex strings.
 */
export function parseCssAlpha(color: string): number {
  const trimmed = color.trim().toLowerCase()
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none') return 0

  // CSS Color 4 slash alpha syntax: e.g. "rgb(0 0 0 / 0.5)" or "oklch(0.5 0.1 200 / 40%)"
  const slashIdx = trimmed.lastIndexOf('/')
  if (slashIdx !== -1) {
    const closeIdx = trimmed.indexOf(')', slashIdx)
    const raw = (closeIdx === -1 ? trimmed.slice(slashIdx + 1) : trimmed.slice(slashIdx + 1, closeIdx)).trim()
    if (raw.endsWith('%')) {
      const pct = Number.parseFloat(raw.slice(0, -1))
      return Number.isFinite(pct) ? Math.min(1, Math.max(0, pct / 100)) : 1
    }
    const num = Number.parseFloat(raw)
    return Number.isFinite(num) ? Math.min(1, Math.max(0, num)) : 1
  }

  // Legacy comma syntax: rgba(r, g, b, a) / hsla(h, s, l, a)
  if (trimmed.startsWith('rgba(') || trimmed.startsWith('hsla(')) {
    const lastComma = trimmed.lastIndexOf(',')
    if (lastComma !== -1) {
      const raw = trimmed.slice(lastComma + 1, trimmed.indexOf(')', lastComma)).trim()
      if (raw.endsWith('%')) {
        const pct = Number.parseFloat(raw.slice(0, -1))
        return Number.isFinite(pct) ? Math.min(1, Math.max(0, pct / 100)) : 1
      }
      const num = Number.parseFloat(raw)
      return Number.isFinite(num) ? Math.min(1, Math.max(0, num)) : 1
    }
  }

  // Hex with alpha (#rgba or #rrggbbaa)
  if (trimmed.startsWith('#')) {
    if (trimmed.length === 5) {
      const a = Number.parseInt(trimmed[4]! + trimmed[4]!, 16)
      return Number.isFinite(a) ? a / 255 : 1
    }
    if (trimmed.length === 9) {
      const a = Number.parseInt(trimmed.slice(7, 9), 16)
      return Number.isFinite(a) ? a / 255 : 1
    }
  }

  // Opaque rgb(...), hsl(...), named colors, #rgb, #rrggbb
  return 1
}

export function intersectRects(a: Rect, b: Rect): Rect {
  return {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  }
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

/**
 * Pure geometric placement engine for floating/hover Cost Annotation pills.
 *
 * Guarantees:
 * - Hides immediately when the anchor is collapsed, scrolled/clipped out of its
 *   overflow container, or scrolled off any viewport edge (never sticks to edges).
 * - Tries right -> left -> top -> bottom within viewport + scrollable ancestor bounds.
 * - Never overlaps the anchor text or spills outside viewport/scroll bounds; hides cleanly
 *   when no collision-free slot fits.
 */
export function computePillPlacement(input: PillPlacementInput): PillPlacementResult {
  const {
    anchorRect,
    clipRect,
    scrollClipRect,
    viewportWidth,
    viewportHeight,
    pillWidth,
    pillHeight,
  } = input
  const edgePad = input.edgePad ?? DEFAULT_EDGE_PAD
  const gap = input.gap ?? DEFAULT_GAP

  const anchorW = anchorRect.right - anchorRect.left
  const anchorH = anchorRect.bottom - anchorRect.top
  if (anchorW <= 0 || anchorH <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { visible: false, side: 'hidden' }
  }

  const viewportRect: Rect = {
    left: 0,
    top: 0,
    right: viewportWidth,
    bottom: viewportHeight,
  }
  const effectiveClip = intersectRects(clipRect, viewportRect)
  const visibleAnchorRect = intersectRects(anchorRect, effectiveClip)

  const visW = visibleAnchorRect.right - visibleAnchorRect.left
  const visH = visibleAnchorRect.bottom - visibleAnchorRect.top

  // Require a meaningful visible portion of the anchor (at least 35%, capped at 14×10px)
  // so pills vanish the instant a price slides out of its overflow container or viewport edge.
  const minVisW = Math.min(anchorW * 0.35, 14)
  const minVisH = Math.min(anchorH * 0.35, 10)
  if (visW < minVisW || visH < minVisH) {
    return { visible: false, side: 'hidden' }
  }

  // Allowed bounding box for the pill itself:
  // Always stay inside viewport minus edgePad, and also respect scrollable containers
  // (e.g. horizontal carousels or drawers) so pills never spill outside a scroll pane.
  const boundsLeft = Math.max(edgePad, scrollClipRect.left + 2)
  const boundsRight = Math.min(viewportWidth - edgePad, scrollClipRect.right - 2)
  const boundsTop = Math.max(edgePad, scrollClipRect.top + 2)
  const boundsBottom = Math.min(viewportHeight - edgePad, scrollClipRect.bottom - 2)

  if (boundsRight - boundsLeft < pillWidth || boundsBottom - boundsTop < pillHeight) {
    return { visible: false, side: 'hidden' }
  }

  const idealY = visibleAnchorRect.top + (visH - pillHeight) / 2
  const clampedY = clamp(idealY, boundsTop, boundsBottom - pillHeight)

  // Only allow horizontal placement if clampedY stays vertically aligned with the anchor
  const verticallyAligned =
    clampedY <= visibleAnchorRect.bottom + 4 && clampedY + pillHeight >= visibleAnchorRect.top - 4

  // 1. Preferred: right of anchor
  if (verticallyAligned) {
    const rightX = visibleAnchorRect.right + gap
    if (rightX >= boundsLeft && rightX + pillWidth <= boundsRight) {
      return {
        visible: true,
        x: rightX,
        y: clampedY,
        side: 'right',
        visibleAnchorRect,
      }
    }

    // 2. Flip to left of anchor when near right screen/carousel edge
    const leftX = visibleAnchorRect.left - pillWidth - gap
    if (leftX >= boundsLeft && leftX + pillWidth <= boundsRight) {
      return {
        visible: true,
        x: leftX,
        y: clampedY,
        side: 'left',
        visibleAnchorRect,
      }
    }
  }

  const alignedX = clamp(visibleAnchorRect.left, boundsLeft, boundsRight - pillWidth)

  // 3. Above anchor
  const topY = visibleAnchorRect.top - pillHeight - 4
  if (topY >= boundsTop && topY + pillHeight <= boundsBottom) {
    return {
      visible: true,
      x: alignedX,
      y: topY,
      side: 'top',
      visibleAnchorRect,
    }
  }

  // 4. Below anchor
  const bottomY = visibleAnchorRect.bottom + 4
  if (bottomY >= boundsTop && bottomY + pillHeight <= boundsBottom) {
    return {
      visible: true,
      x: alignedX,
      y: bottomY,
      side: 'bottom',
      visibleAnchorRect,
    }
  }

  return { visible: false, side: 'hidden' }
}

const REPLACED_OCCLUDER_TAGS: ReadonlySet<string> = new Set([
  'IMG',
  'VIDEO',
  'CANVAS',
  'IFRAME',
  'EMBED',
  'OBJECT',
])

const ZERO_CLIP_PATH_RE =
  /^(?:inset\(\s*(?:100%|50%\s+50%)|circle\(\s*0(?:px|%|em|rem)?\b|ellipse\(\s*0(?:px|%|em|rem)?\b|polygon\(\s*0(?:px)?\s+0(?:px)?(?:\s*,\s*0(?:px)?\s+0(?:px)?)*\s*\))/i

const ZERO_LEGACY_CLIP_RE = /^rect\(\s*0(?:px)?\s*,\s*0(?:px)?\s*,\s*0(?:px)?\s*,\s*0(?:px)?\s*\)$/i

export function isCollapsedClipStyle(style: CSSStyleDeclaration): boolean {
  if (style.clipPath && style.clipPath !== 'none' && ZERO_CLIP_PATH_RE.test(style.clipPath)) {
    return true
  }
  if (style.clip && style.clip !== 'auto' && ZERO_LEGACY_CLIP_RE.test(style.clip)) {
    return true
  }
  return false
}

function isFixedContainingBlock(style: CSSStyleDeclaration): boolean {
  if (style.transform && style.transform !== 'none') return true
  if (style.perspective && style.perspective !== 'none') return true
  if (style.filter && style.filter !== 'none') return true
  const backdrop = (style as CSSStyleDeclaration & { backdropFilter?: string }).backdropFilter
  if (backdrop && backdrop !== 'none') return true
  if (
    style.contain &&
    (style.contain.includes('paint') ||
      style.contain.includes('layout') ||
      style.contain.includes('strict') ||
      style.contain.includes('content'))
  ) {
    return true
  }
  if (style.willChange && (style.willChange.includes('transform') || style.willChange.includes('filter'))) {
    return true
  }
  return false
}

function getParentCrossingShadow(el: Element): Element | null {
  if (el.parentElement) return el.parentElement
  const root = el.getRootNode()
  if (typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot) {
    return root.host
  }
  return null
}

function isOverflowClipping(value: string): boolean {
  return value === 'hidden' || value === 'clip' || value === 'scroll' || value === 'auto'
}

function isOverflowScrollable(value: string): boolean {
  return value === 'auto' || value === 'scroll'
}

export interface AnchorGeometry {
  readonly visible: boolean
  readonly layer: 'doc' | 'fixed'
  readonly anchorRect: Rect
  readonly clipRect: Rect
  readonly scrollClipRect: Rect
  readonly hasDynamicAncestor: boolean
}

const EMPTY_RECT: Rect = { left: 0, top: 0, right: 0, bottom: 0 }

/**
 * Inspects an anchor element and its CSS containing/clipping ancestor chain
 * in a pure READ pass (sharing per-pass style & rect caches across all anchors).
 *
 * Respects:
 * - CSS `visibility`, `opacity`, `display`, `content-visibility`, and `clip-path`
 * - CSS `position: absolute` / `position: fixed` containing-block clipping semantics
 * - CSS Viewport Overflow Propagation (`body` overflow propagates to viewport when `html` is visible)
 * - Open Shadow DOM host boundaries
 */
export function inspectAnchorGeometry(
  doc: Document,
  anchor: HTMLElement,
  vw: number,
  vh: number,
  getStyle: (el: Element) => CSSStyleDeclaration,
  getRect: (el: Element) => DOMRect
): AnchorGeometry {
  const hiddenResult: AnchorGeometry = {
    visible: false,
    layer: 'doc',
    anchorRect: EMPTY_RECT,
    clipRect: EMPTY_RECT,
    scrollClipRect: EMPTY_RECT,
    hasDynamicAncestor: false,
  }

  if (!anchor.isConnected || vw <= 0 || vh <= 0) return hiddenResult

  // Inline collapsed / display:none check (fast)
  if (typeof anchor.getClientRects === 'function' && anchor.getClientRects().length === 0) {
    return hiddenResult
  }

  const rawRect = getRect(anchor)
  if (rawRect.width <= 0 || rawRect.height <= 0) return hiddenResult

  const elStyle = getStyle(anchor)
  if (
    elStyle.display === 'none' ||
    elStyle.visibility === 'hidden' ||
    elStyle.visibility === 'collapse' ||
    Number.parseFloat(elStyle.opacity) === 0 ||
    isCollapsedClipStyle(elStyle)
  ) {
    return hiddenResult
  }

  const docEl = doc.documentElement
  const body = doc.body
  const docElStyle = docEl ? getStyle(docEl) : null
  const htmlHasNonVisibleOverflow = Boolean(
    docElStyle &&
      (docElStyle.overflowX !== 'visible' || docElStyle.overflowY !== 'visible')
  )
  const htmlIsFixedCB = Boolean(docElStyle && isFixedContainingBlock(docElStyle))

  let clipLeft = 0
  let clipTop = 0
  let clipRight = vw
  let clipBottom = vh

  let scrollClipLeft = 0
  let scrollClipTop = 0
  let scrollClipRight = vw
  let scrollClipBottom = vh

  let inFixed = elStyle.position === 'fixed'
  let inAbs = elStyle.position === 'absolute'
  let layer: 'doc' | 'fixed' = inFixed && !htmlIsFixedCB ? 'fixed' : 'doc'
  let hasDynamicAncestor = elStyle.position === 'sticky'

  let cur = getParentCrossingShadow(anchor)
  let steps = 0

  while (cur && cur !== docEl && steps < 40) {
    steps++
    const st = getStyle(cur)

    // Visibility, opacity & collapsed clip-path apply across containing blocks
    if (
      st.display === 'none' ||
      st.visibility === 'hidden' ||
      st.visibility === 'collapse' ||
      Number.parseFloat(st.opacity) === 0 ||
      (st as CSSStyleDeclaration & { contentVisibility?: string }).contentVisibility === 'hidden' ||
      isCollapsedClipStyle(st)
    ) {
      return hiddenResult
    }

    if (st.position === 'fixed' && !htmlIsFixedCB) {
      layer = 'fixed'
    } else if (st.position === 'sticky') {
      hasDynamicAncestor = true
    }

    const fixedCB = isFixedContainingBlock(st)

    // Skip overflow clipping on ancestors bypassed by position:fixed / position:absolute
    let canClip = true
    if (inFixed) {
      if (!fixedCB) {
        canClip = false
      } else {
        inFixed = false
      }
    } else if (inAbs) {
      if (st.position === 'static' && !fixedCB) {
        canClip = false
      } else {
        inAbs = false
      }
    }

    // CSS Overflow §3.3: body overflow propagates to viewport when <html> has overflow:visible
    if (cur === body && !htmlHasNonVisibleOverflow) {
      canClip = false
    }

    // Non-replaced display:inline boxes ignore overflow properties (and report clientWidth === 0)
    if (canClip && st.display !== 'inline') {
      const ox = st.overflowX
      const oy = st.overflowY
      const paintContained =
        Boolean(st.contain) &&
        (st.contain.includes('paint') ||
          st.contain.includes('strict') ||
          st.contain.includes('content'))
      const clipsX = isOverflowClipping(ox) || paintContained
      const clipsY = isOverflowClipping(oy) || paintContained

      if (clipsX || clipsY) {
        const r = getRect(cur)
        const cLeft = r.left + cur.clientLeft
        const cTop = r.top + cur.clientTop
        const cRight = cLeft + cur.clientWidth
        const cBottom = cTop + cur.clientHeight

        if (clipsX) {
          clipLeft = Math.max(clipLeft, cLeft)
          clipRight = Math.min(clipRight, cRight)
          if (isOverflowScrollable(ox) && cur.scrollWidth > cur.clientWidth + 1) {
            hasDynamicAncestor = true
            scrollClipLeft = Math.max(scrollClipLeft, cLeft)
            scrollClipRight = Math.min(scrollClipRight, cRight)
          }
        }
        if (clipsY) {
          clipTop = Math.max(clipTop, cTop)
          clipBottom = Math.min(clipBottom, cBottom)
          if (isOverflowScrollable(oy) && cur.scrollHeight > cur.clientHeight + 1) {
            hasDynamicAncestor = true
            scrollClipTop = Math.max(scrollClipTop, cTop)
            scrollClipBottom = Math.min(scrollClipBottom, cBottom)
          }
        }

        if (clipRight <= clipLeft || clipBottom <= clipTop) {
          return hiddenResult
        }
      }
    }

    if (st.position === 'fixed') {
      inFixed = true
    } else if (st.position === 'absolute') {
      inAbs = true
    }

    cur = getParentCrossingShadow(cur)
  }

  return {
    visible: true,
    layer,
    anchorRect: {
      left: rawRect.left,
      top: rawRect.top,
      right: rawRect.right,
      bottom: rawRect.bottom,
    },
    clipRect: {
      left: clipLeft,
      top: clipTop,
      right: clipRight,
      bottom: clipBottom,
    },
    scrollClipRect: {
      left: scrollClipLeft,
      top: scrollClipTop,
      right: scrollClipRight,
      bottom: scrollClipBottom,
    },
    hasDynamicAncestor,
  }
}

function isVisuallyOpaqueOccluder(
  el: Element,
  getStyle: (el: Element) => CSSStyleDeclaration,
  cx: number,
  cy: number
): boolean {
  const tag = el.tagName
  if (tag === 'DIALOG' || el.getAttribute('aria-modal') === 'true' || el.getAttribute('role') === 'dialog') {
    return true
  }
  if (REPLACED_OCCLUDER_TAGS.has(tag)) {
    const st = getStyle(el)
    return st.visibility !== 'hidden' && Number.parseFloat(st.opacity) >= 0.1
  }

  const st = getStyle(el)
  if (st.visibility === 'hidden' || st.visibility === 'collapse') return false
  const opacity = Number.parseFloat(st.opacity)
  if (Number.isFinite(opacity) && opacity < 0.08) return false

  if (st.backgroundImage && st.backgroundImage !== 'none') return true

  const backdrop = (st as CSSStyleDeclaration & { backdropFilter?: string }).backdropFilter
  if (backdrop && backdrop !== 'none') return true

  const bgAlpha = parseCssAlpha(st.backgroundColor)
  if (bgAlpha * (Number.isFinite(opacity) ? opacity : 1) >= 0.15) {
    return true
  }

  // Handle Web Component overlays (modals/drawers) whose opaque surface lives inside an open ShadowRoot
  if (el.shadowRoot && typeof el.shadowRoot.elementFromPoint === 'function') {
    const shadowHit = el.shadowRoot.elementFromPoint(cx, cy)
    if (shadowHit && shadowHit !== el) {
      return isVisuallyOpaqueOccluder(shadowHit, getStyle, cx, cy)
    }
  }

  return false
}

function isRelatedToAnchor(node: Element, anchor: HTMLElement): boolean {
  if (node === anchor) return true
  if (anchor.contains(node) || node.contains(anchor)) return true
  // Handle Shadow DOM: node could be the shadow host containing anchor
  const root = anchor.getRootNode()
  if (typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot) {
    const host = root.host
    if (node === host || node.contains(host)) return true
  }
  return false
}

/**
 * Checks whether the visible region of `anchor` is visually covered by an opaque
 * element (sticky header, modal, backdrop, drawer, dropdown, image) while explicitly
 * allowing transparent click-target overlays (e.g. stretched card `<a>` links).
 */
export function isAnchorOccluded(
  doc: Document,
  anchor: HTMLElement,
  visibleAnchorRect: Rect,
  vw: number,
  vh: number,
  overlayAttr: string,
  getStyle: (el: Element) => CSSStyleDeclaration
): boolean {
  if (typeof doc.elementFromPoint !== 'function') return false

  const cx = clamp((visibleAnchorRect.left + visibleAnchorRect.right) / 2, 0.5, vw - 0.5)
  const cy = clamp((visibleAnchorRect.top + visibleAnchorRect.bottom) / 2, 0.5, vh - 0.5)

  const topHit = doc.elementFromPoint(cx, cy)
  if (!topHit) return false

  // Fast path: center of price directly hits anchor, a child inside it, or an enclosing ancestor
  if (isRelatedToAnchor(topHit, anchor)) return false

  if (typeof doc.elementsFromPoint === 'function') {
    const stack = doc.elementsFromPoint(cx, cy)
    for (let i = 0; i < stack.length; i++) {
      const el = stack[i]!
      if (el.hasAttribute(overlayAttr)) continue
      if (isRelatedToAnchor(el, anchor)) {
        // Reached anchor cleanly; everything painted above it was visually transparent
        return false
      }
      if (isVisuallyOpaqueOccluder(el, getStyle, cx, cy)) {
        return true
      }
    }
    return false
  }

  return !topHit.hasAttribute(overlayAttr) && isVisuallyOpaqueOccluder(topHit, getStyle, cx, cy)
}
