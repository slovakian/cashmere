export interface Rect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export type PlacementSide = 'right' | 'left' | 'top' | 'bottom'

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
  /** Preferred side order to try. Defaults to ['right', 'left', 'top', 'bottom']. */
  readonly sideOrder?: readonly PlacementSide[]
  /**
   * Optional pure collision predicate: returns true if placing a pill at `pillRect`
   * on `side` will NOT overlap page text, logos/icons, buttons, or other pills.
   */
  readonly isSlotClear?: (pillRect: Rect, side: PlacementSide) => boolean
  /**
   * When false, vertical ('top' / 'bottom') slots are skipped (used for inline
   * mid-sentence prices when user prefers hover or hiding over floating above prose).
   * Defaults to true.
   */
  readonly allowVerticalFallback?: boolean
}

export type PillPlacementResult =
  | {
      readonly visible: true
      readonly x: number
      readonly y: number
      readonly side: PlacementSide
      readonly pillRect: Rect
      readonly visibleAnchorRect: Rect
    }
  | {
      readonly visible: false
      readonly side: 'hidden'
      /**
       * - 'offscreen': anchor is collapsed, clipped, or scrolled out of view.
       * - 'crowded': anchor is visible, but every permitted slot either fell out
       *   of bounds or collided with surrounding text/UI.
       */
      readonly reason: 'offscreen' | 'crowded'
      readonly visibleAnchorRect?: Rect
    }

const DEFAULT_EDGE_PAD = 4
const DEFAULT_GAP = 6
const DEFAULT_SIDE_ORDER: readonly PlacementSide[] = ['right', 'left', 'top', 'bottom']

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
    const raw = (
      closeIdx === -1 ? trimmed.slice(slashIdx + 1) : trimmed.slice(slashIdx + 1, closeIdx)
    ).trim()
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
      const closeIdx = trimmed.indexOf(')', lastComma)
      const raw = (
        closeIdx === -1 ? trimmed.slice(lastComma + 1) : trimmed.slice(lastComma + 1, closeIdx)
      ).trim()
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

export function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.left < b.right + margin &&
    a.right + margin > b.left &&
    a.top < b.bottom + margin &&
    a.bottom + margin > b.top
  )
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

/**
 * Pure geometric placement engine for floating/hover Cost Annotation pills.
 *
 * Guarantees:
 * - Hides immediately with `reason: 'offscreen'` when the anchor is collapsed,
 *   scrolled/clipped out of its overflow container, or scrolled off any viewport edge.
 * - Evaluates candidate slots in `sideOrder` (default: right -> left -> top -> bottom)
 *   within viewport + scrollable ancestor bounds, consulting `isSlotClear` so persistent
 *   floating badges never cover adjacent text, logos, buttons, or other pills.
 * - Returns `reason: 'crowded'` when the anchor is visible but no permitted collision-free
 *   slot fits, allowing the caller to degrade cleanly to hover or show nothing.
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
    isSlotClear,
  } = input
  const edgePad = Math.max(0, Number.isFinite(input.edgePad) ? input.edgePad! : DEFAULT_EDGE_PAD)
  const gap = Math.max(0, Number.isFinite(input.gap) ? input.gap! : DEFAULT_GAP)
  const sideOrder = input.sideOrder ?? DEFAULT_SIDE_ORDER
  const allowVerticalFallback = input.allowVerticalFallback ?? true

  if (
    !Number.isFinite(anchorRect.left) ||
    !Number.isFinite(anchorRect.top) ||
    !Number.isFinite(anchorRect.right) ||
    !Number.isFinite(anchorRect.bottom) ||
    !Number.isFinite(clipRect.left) ||
    !Number.isFinite(clipRect.top) ||
    !Number.isFinite(clipRect.right) ||
    !Number.isFinite(clipRect.bottom) ||
    !Number.isFinite(scrollClipRect.left) ||
    !Number.isFinite(scrollClipRect.top) ||
    !Number.isFinite(scrollClipRect.right) ||
    !Number.isFinite(scrollClipRect.bottom) ||
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    !Number.isFinite(pillWidth) ||
    !Number.isFinite(pillHeight) ||
    pillWidth <= 0 ||
    pillHeight <= 0
  ) {
    return { visible: false, side: 'hidden', reason: 'offscreen' }
  }

  const anchorW = anchorRect.right - anchorRect.left
  const anchorH = anchorRect.bottom - anchorRect.top
  if (anchorW <= 0 || anchorH <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { visible: false, side: 'hidden', reason: 'offscreen' }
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
    return { visible: false, side: 'hidden', reason: 'offscreen' }
  }

  // Allowed bounding box for the pill itself:
  // Always stay inside viewport minus edgePad, and also respect scrollable containers
  // (e.g. horizontal carousels or drawers) so pills never spill outside a scroll pane.
  const boundsLeft = Math.max(edgePad, scrollClipRect.left + 2)
  const boundsRight = Math.min(viewportWidth - edgePad, scrollClipRect.right - 2)
  const boundsTop = Math.max(edgePad, scrollClipRect.top + 2)
  const boundsBottom = Math.min(viewportHeight - edgePad, scrollClipRect.bottom - 2)

  if (boundsRight - boundsLeft < pillWidth || boundsBottom - boundsTop < pillHeight) {
    return { visible: false, side: 'hidden', reason: 'crowded', visibleAnchorRect }
  }

  const idealY = visibleAnchorRect.top + (visH - pillHeight) / 2
  const clampedY = clamp(idealY, boundsTop, boundsBottom - pillHeight)

  // Only allow horizontal placement if clampedY stays vertically aligned with the anchor
  const verticallyAligned =
    clampedY <= visibleAnchorRect.bottom + 4 && clampedY + pillHeight >= visibleAnchorRect.top - 4

  const centeredX = clamp(
    visibleAnchorRect.left + (visW - pillWidth) / 2,
    boundsLeft,
    boundsRight - pillWidth
  )
  const horizontallyAligned =
    centeredX <= visibleAnchorRect.right + 4 && centeredX + pillWidth >= visibleAnchorRect.left - 4

  for (let i = 0; i < sideOrder.length; i++) {
    const side = sideOrder[i]!
    let x: number
    let y: number

    if (side === 'right') {
      if (!verticallyAligned) continue
      x = visibleAnchorRect.right + gap
      y = clampedY
      if (x < boundsLeft || x + pillWidth > boundsRight) continue
    } else if (side === 'left') {
      if (!verticallyAligned) continue
      x = visibleAnchorRect.left - pillWidth - gap
      y = clampedY
      if (x < boundsLeft || x + pillWidth > boundsRight) continue
    } else if (side === 'top') {
      if (!allowVerticalFallback || !horizontallyAligned) continue
      x = centeredX
      y = visibleAnchorRect.top - pillHeight - 4
      if (y < boundsTop || y + pillHeight > boundsBottom) continue
    } else {
      if (!allowVerticalFallback || !horizontallyAligned) continue
      x = centeredX
      y = visibleAnchorRect.bottom + 4
      if (y < boundsTop || y + pillHeight > boundsBottom) continue
    }

    const pillRect: Rect = {
      left: x,
      top: y,
      right: x + pillWidth,
      bottom: y + pillHeight,
    }
    if (isSlotClear && !isSlotClear(pillRect, side)) {
      continue
    }

    return {
      visible: true,
      x,
      y,
      side,
      pillRect,
      visibleAnchorRect,
    }
  }

  return { visible: false, side: 'hidden', reason: 'crowded', visibleAnchorRect }
}

const REPLACED_OCCLUDER_TAGS: ReadonlySet<string> = new Set([
  'IMG',
  'VIDEO',
  'CANVAS',
  'IFRAME',
  'EMBED',
  'OBJECT',
])

const GRAPHIC_OR_CONTROL_TAGS: ReadonlySet<string> = new Set([
  'SVG',
  'IMG',
  'PICTURE',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'IFRAME',
  'EMBED',
  'OBJECT',
  'BUTTON',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'METER',
  'PROGRESS',
])

const BLOCK_LIKE_DISPLAYS: ReadonlySet<string> = new Set([
  'block',
  'list-item',
  'table-cell',
  'flex',
  'grid',
])

const HIDDEN_SR_CLASS_RE =
  /(?:a-offscreen|sr-only|visually-hidden|screen-reader-text|screen-reader-only|visuallyhidden)/i

const ZERO_CLIP_PATH_RE =
  /^(?:inset\(\s*(?:100%|50%\s+50%)|circle\(\s*0(?:px|%|em|rem)?\b|ellipse\(\s*0(?:px|%|em|rem)?\b|polygon\(\s*0(?:px)?\s+0(?:px)?(?:\s*,\s*0(?:px)?\s+0(?:px)?)*\s*\))/i

const LEGACY_RECT_CLIP_RE =
  /^rect\(\s*(-?\d+(?:\.\d+)?)(?:px)?[\s,]+(-?\d+(?:\.\d+)?)(?:px)?[\s,]+(-?\d+(?:\.\d+)?)(?:px)?[\s,]+(-?\d+(?:\.\d+)?)(?:px)?\s*\)$/i

export function isCollapsedClipStyle(style: CSSStyleDeclaration): boolean {
  if (style.clipPath && style.clipPath !== 'none' && ZERO_CLIP_PATH_RE.test(style.clipPath)) {
    return true
  }
  if (style.clip && style.clip !== 'auto') {
    const m = LEGACY_RECT_CLIP_RE.exec(style.clip.trim())
    if (m) {
      const top = Number.parseFloat(m[1]!)
      const right = Number.parseFloat(m[2]!)
      const bottom = Number.parseFloat(m[3]!)
      const left = Number.parseFloat(m[4]!)
      if (top >= bottom || left >= right) return true
    }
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
  if (
    style.willChange &&
    (style.willChange.includes('transform') || style.willChange.includes('filter'))
  ) {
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

function isAncestorCrossingShadow(potentialAncestor: Element, node: Element): boolean {
  if (potentialAncestor === node) return false
  if (potentialAncestor.contains(node)) return true
  let cur: Element | null = getParentCrossingShadow(node)
  let steps = 0
  while (cur && steps < 40) {
    if (cur === potentialAncestor) return true
    cur = getParentCrossingShadow(cur)
    steps++
  }
  return false
}

function isOverflowClipping(value: string): boolean {
  return value === 'hidden' || value === 'clip' || value === 'scroll' || value === 'auto'
}

function isOverflowScrollable(value: string): boolean {
  return value === 'auto' || value === 'scroll'
}

function isElementVisuallyHidden(
  el: Element,
  getStyle: (node: Element) => CSSStyleDeclaration
): boolean {
  if (el.hasAttribute('hidden') || el.hasAttribute('inert')) return true
  const cls = typeof el.className === 'string' ? el.className : ''
  if (cls && HIDDEN_SR_CLASS_RE.test(cls)) return true
  const st = getStyle(el)
  if (
    st.display === 'none' ||
    st.visibility === 'hidden' ||
    st.visibility === 'collapse' ||
    Number.parseFloat(st.opacity) === 0 ||
    isCollapsedClipStyle(st)
  ) {
    return true
  }
  return false
}

function getTrimmedTextBounds(textNode: Text): { start: number; end: number } | null {
  const val = textNode.nodeValue
  if (!val) return null
  let start = 0
  let end = val.length - 1
  while (start <= end && /\s/.test(val[start]!)) start++
  while (end >= start && /\s/.test(val[end]!)) end--
  if (start > end) return null
  return { start, end: end + 1 }
}

function trimmedTextOverlapsRect(textNode: Text, target: Rect, range: Range): boolean {
  const bounds = getTrimmedTextBounds(textNode)
  if (!bounds) return false
  try {
    range.setStart(textNode, bounds.start)
    range.setEnd(textNode, bounds.end)
    const rects = range.getClientRects()
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i]!
      if (r.width <= 0 || r.height <= 0) continue
      if (rectsOverlap(r, target)) return true
    }
  } catch {
    return false
  }
  return false
}

/**
 * Tightens a wide block-level anchor's rect (e.g. `<div class="price">$29.99</div>`
 * stretching 240px across a card) to its visible text bounds so floating pills sit
 * beside the price text instead of colliding with adjacent grid columns.
 * Also handles multi-line wrapped inline spans by anchoring to their last visible line.
 */
function resolveTightAnchorRect(
  anchor: HTMLElement,
  rawRect: DOMRect,
  elStyle: CSSStyleDeclaration,
  getStyle: (el: Element) => CSSStyleDeclaration,
  range: Range | null
): Rect {
  const fallback: Rect = {
    left: rawRect.left,
    top: rawRect.top,
    right: rawRect.right,
    bottom: rawRect.bottom,
  }

  // Multi-line wrapped inline element -> anchor to its last non-empty line fragment
  if (elStyle.display === 'inline' && typeof anchor.getClientRects === 'function') {
    const rects = anchor.getClientRects()
    if (rects.length > 1) {
      for (let i = rects.length - 1; i >= 0; i--) {
        const r = rects[i]!
        if (r.width > 1 && r.height > 1) {
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
        }
      }
    }
    return fallback
  }

  // Full-width block element with >= 32px of trailing empty space beyond its visible text
  if (!range || !BLOCK_LIKE_DISPLAYS.has(elStyle.display) || rawRect.width < 96) {
    return fallback
  }

  let minLeft = Number.POSITIVE_INFINITY
  let minTop = Number.POSITIVE_INFINITY
  let maxRight = Number.NEGATIVE_INFINITY
  let maxBottom = Number.NEGATIVE_INFINITY

  const stack: Node[] = [anchor]
  let visited = 0
  while (stack.length > 0 && visited < 40) {
    const node = stack.pop()!
    visited++
    if (node.nodeType === 3) {
      const bounds = getTrimmedTextBounds(node as Text)
      if (!bounds) continue
      try {
        range.setStart(node, bounds.start)
        range.setEnd(node, bounds.end)
        const rects = range.getClientRects()
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i]!
          if (r.width <= 0 || r.height <= 0) continue
          minLeft = Math.min(minLeft, r.left)
          minTop = Math.min(minTop, r.top)
          maxRight = Math.max(maxRight, r.right)
          maxBottom = Math.max(maxBottom, r.bottom)
        }
      } catch {
        // Ignore range errors on detached nodes
      }
      continue
    }
    if (node.nodeType !== 1) continue
    const el = node as Element
    if (el !== anchor && isElementVisuallyHidden(el, getStyle)) continue
    for (let c = el.lastChild; c; c = c.previousSibling) {
      stack.push(c)
    }
  }

  if (!Number.isFinite(minLeft) || !Number.isFinite(maxRight)) {
    return fallback
  }

  const tight = intersectRects(
    { left: minLeft, top: minTop, right: maxRight, bottom: maxBottom },
    fallback
  )
  const tightW = tight.right - tight.left
  const tightH = tight.bottom - tight.top
  if (tightW > 4 && tightH > 4 && rawRect.width - tightW >= 32) {
    return tight
  }

  return fallback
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
  getRect: (el: Element) => DOMRect,
  sharedRange?: Range | null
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

    // Skip overflow clipping on ancestors bypassed by position:fixed / position:absolute.
    // Under CSS Transforms Level 1, a fixed-position element trapped inside a transformed/filtered/
    // paint-contained ancestor scrolls WITH that ancestor in document space, not the viewport!
    let canClip = true
    if (inFixed) {
      if (!fixedCB) {
        canClip = false
      } else {
        inFixed = false
        layer = 'doc'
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

  const anchorRect = resolveTightAnchorRect(anchor, rawRect, elStyle, getStyle, sharedRange ?? null)

  return {
    visible: true,
    layer,
    anchorRect,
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

function hasVisibleBorder(style: CSSStyleDeclaration): boolean {
  const sides: readonly [string, string, string][] = [
    [style.borderTopWidth, style.borderTopStyle, style.borderTopColor],
    [style.borderRightWidth, style.borderRightStyle, style.borderRightColor],
    [style.borderBottomWidth, style.borderBottomStyle, style.borderBottomColor],
    [style.borderLeftWidth, style.borderLeftStyle, style.borderLeftColor],
  ]
  for (let i = 0; i < sides.length; i++) {
    const [w, s, c] = sides[i]!
    if (s && s !== 'none' && s !== 'hidden' && Number.parseFloat(w) >= 0.5 && parseCssAlpha(c) >= 0.08) {
      return true
    }
  }
  return false
}

function isGraphicOrControlElement(el: Element): boolean {
  if (el.namespaceURI === 'http://www.w3.org/2000/svg') return true
  return GRAPHIC_OR_CONTROL_TAGS.has(el.tagName.toUpperCase())
}

function hasDirectTextOverlapping(el: Element, target: Rect, range: Range | null): boolean {
  if (!range) return false
  for (let child = el.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 3 && trimmedTextOverlapsRect(child as Text, target, range)) {
      return true
    }
  }
  return false
}

function isTransparentEmptyOverlay(
  el: Element,
  getStyle: (node: Element) => CSSStyleDeclaration
): boolean {
  if (isGraphicOrControlElement(el)) return false
  if (el.childElementCount > 0) return false
  const text = el.textContent
  if (text && /\S/.test(text)) return false
  const st = getStyle(el)
  if (st.backgroundImage && st.backgroundImage !== 'none') return false
  if (parseCssAlpha(st.backgroundColor) >= 0.08) return false
  if (hasVisibleBorder(st)) return false
  if (st.boxShadow && st.boxShadow !== 'none') return false
  return true
}

function isVisuallyDistinctBox(
  el: Element,
  getStyle: (node: Element) => CSSStyleDeclaration
): boolean {
  const st = getStyle(el)
  if (st.display === 'none' || st.visibility === 'hidden' || Number.parseFloat(st.opacity) < 0.08) {
    return false
  }
  if (st.backgroundImage && st.backgroundImage !== 'none') return true
  if (parseCssAlpha(st.backgroundColor) >= 0.08) return true
  if (hasVisibleBorder(st)) return true
  if (st.boxShadow && st.boxShadow !== 'none') return true
  return false
}

function subtreeContentOverlapsRect(
  root: Element,
  target: Rect,
  anchor: HTMLElement,
  overlayAttr: string,
  getStyle: (node: Element) => CSSStyleDeclaration,
  getRect: (node: Element) => DOMRect,
  range: Range | null
): boolean {
  const stack: Node[] = [root]
  let steps = 0
  while (stack.length > 0 && steps < 48) {
    const node = stack.pop()!
    steps++
    if (node.nodeType === 3) {
      if (range && trimmedTextOverlapsRect(node as Text, target, range)) {
        return true
      }
      continue
    }
    if (node.nodeType !== 1) continue
    const el = node as Element
    if (el === anchor || el.hasAttribute(overlayAttr)) continue
    if (el.contains(anchor)) continue
    if (isElementVisuallyHidden(el, getStyle)) continue

    const r = getRect(el)
    if (r.width <= 0 || r.height <= 0 || !rectsOverlap(r, target)) continue

    if (isGraphicOrControlElement(el)) return true

    const st = getStyle(el)
    if (st.display !== 'inline' && isVisuallyDistinctBox(el, getStyle)) {
      return true
    }

    // For inline elements, check exact line-fragment rects before descending
    if (st.display === 'inline' && typeof el.getClientRects === 'function') {
      const fragRects = el.getClientRects()
      let anyFragOverlaps = false
      for (let i = 0; i < fragRects.length; i++) {
        const fr = fragRects[i]!
        if (fr.width > 0 && fr.height > 0 && rectsOverlap(fr, target)) {
          anyFragOverlaps = true
          break
        }
      }
      if (!anyFragOverlaps) continue
    }

    for (let c = el.lastChild; c; c = c.previousSibling) {
      stack.push(c)
    }
  }
  return false
}

function getElementsStackAtPoint(
  doc: Document,
  anchorRoot: Document | ShadowRoot,
  px: number,
  py: number
): Element[] {
  const out: Element[] = []
  const seen = new Set<Element>()

  const pushStack = (root: Document | ShadowRoot) => {
    if (typeof root.elementsFromPoint === 'function') {
      const list = root.elementsFromPoint(px, py)
      for (let i = 0; i < list.length; i++) {
        const el = list[i]!
        if (!seen.has(el)) {
          seen.add(el)
          out.push(el)
        }
      }
    } else if (typeof root.elementFromPoint === 'function') {
      const hit = root.elementFromPoint(px, py)
      if (hit && !seen.has(hit)) {
        seen.add(hit)
        out.push(hit)
      }
    }
  }

  pushStack(anchorRoot)
  if (anchorRoot !== doc) {
    pushStack(doc)
  }

  // Descend into any open ShadowRoot hit on top so web component logos/text are detected too
  for (let i = 0; i < Math.min(out.length, 4); i++) {
    const el = out[i]!
    if (el.shadowRoot && el.shadowRoot !== anchorRoot) {
      pushStack(el.shadowRoot)
    }
  }

  return out
}

/**
 * Returns true when `anchor` is an inline element sitting in the middle of running
 * sentence text (visible non-whitespace prose/inline content both before AND after it
 * inside a non-flex/non-grid inline formatting context), e.g.:
 *   "Pay in 4 interest-free payments of <span>$72.25</span> with Klarna or Afterpay."
 */
export function isInlineSentencePrice(
  anchor: HTMLElement,
  getStyle: (el: Element) => CSSStyleDeclaration
): boolean {
  const elStyle = getStyle(anchor)
  if (elStyle.display !== 'inline' && elStyle.display !== 'inline-block') {
    return false
  }

  let cur: Element = anchor
  let parent: Element | null = anchor.parentElement
  let steps = 0
  while (parent && steps < 2) {
    const pStyle = getStyle(parent)
    if (pStyle.display !== 'inline' && pStyle.display !== 'contents') {
      break
    }
    cur = parent
    parent = parent.parentElement
    steps++
  }

  if (!parent || parent.tagName === 'BODY' || parent.tagName === 'HTML') return false
  const pStyle = getStyle(parent)
  if (
    pStyle.display.includes('flex') ||
    pStyle.display.includes('grid') ||
    pStyle.display === 'table' ||
    pStyle.display === 'table-row'
  ) {
    return false
  }

  const hasMeaningfulNode = (node: Node, requireLetters: boolean): boolean => {
    if (node.nodeType === 3) {
      const txt = (node.nodeValue ?? '').trim()
      if (!txt) return false
      return requireLetters ? /[A-Za-z\u00C0-\u024F\u3040-\u9FFF\uAC00-\uD7AF]{2}/.test(txt) : /\S/.test(txt)
    }
    if (node.nodeType === 1) {
      const el = node as Element
      if (isElementVisuallyHidden(el, getStyle)) return false
      if (isGraphicOrControlElement(el)) return true
      const txt = (el.textContent ?? '').trim()
      if (!txt) return false
      return requireLetters ? /[A-Za-z\u00C0-\u024F\u3040-\u9FFF\uAC00-\uD7AF]{2}/.test(txt) : /\S/.test(txt)
    }
    return false
  }

  let hasBefore = false
  for (let prev = cur.previousSibling; prev; prev = prev.previousSibling) {
    if (hasMeaningfulNode(prev, true)) {
      hasBefore = true
      break
    }
  }
  if (!hasBefore) return false

  let hasAfter = false
  for (let next = cur.nextSibling; next; next = next.nextSibling) {
    if (hasMeaningfulNode(next, false)) {
      hasAfter = true
      break
    }
  }
  return hasAfter
}

/**
 * Creates a pure-READ content collision predicate for `computePillPlacement` that returns
 * `true` when `pillRect` is free of:
 * - Other Cashmere floating pills already placed in this pass
 * - Sibling/inline text glyphs, logos, icons, and badges inside the same formatting block
 * - Cross-branch visible elements (buttons, adjacent grid cards, SVGs, text) at sampled points
 *   while explicitly ignoring transparent empty click-target overlays (e.g. stretched card `<a>`s).
 */
export function createContentCollisionChecker(
  doc: Document,
  anchor: HTMLElement,
  vw: number,
  vh: number,
  overlayAttr: string,
  occupiedPillRects: readonly Rect[],
  getStyle: (el: Element) => CSSStyleDeclaration,
  getRect: (el: Element) => DOMRect,
  sharedRange: Range | null
): (pillRect: Rect, side: PlacementSide) => boolean {
  const rootNode = anchor.getRootNode()
  const anchorRoot: Document | ShadowRoot =
    typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot ? rootNode : doc

  // Locate nearest non-inline formatting block around anchor (for exact sibling glyph checks)
  let contextBlock: Element | null = anchor.parentElement
  let blockSteps = 0
  while (contextBlock && blockSteps < 3) {
    const st = getStyle(contextBlock)
    if (st.display !== 'inline' && st.display !== 'contents') break
    contextBlock = contextBlock.parentElement
    blockSteps++
  }
  if (contextBlock && (contextBlock.tagName === 'BODY' || contextBlock.tagName === 'HTML')) {
    contextBlock = null
  }

  return (pillRect: Rect): boolean => {
    // 1. Never overlap another already-placed Cashmere floating pill
    for (let i = 0; i < occupiedPillRects.length; i++) {
      if (rectsOverlap(pillRect, occupiedPillRects[i]!, 2)) {
        return false
      }
    }

    // 2. Exact sibling text & inline element check within anchor's formatting block
    if (contextBlock) {
      let checked = 0
      for (let child = contextBlock.firstChild; child && checked < 60; child = child.nextSibling) {
        checked++
        if (child === anchor) continue
        if (child.nodeType === 3) {
          if (sharedRange && trimmedTextOverlapsRect(child as Text, pillRect, sharedRange)) {
            return false
          }
          continue
        }
        if (child.nodeType === 1) {
          const el = child as Element
          if (el.hasAttribute(overlayAttr)) continue
          if (el.contains(anchor)) {
            // Walk siblings of anchor inside this inline wrapper too
            for (let inner = el.firstChild; inner; inner = inner.nextSibling) {
              if (inner === anchor) continue
              if (inner.nodeType === 3) {
                if (sharedRange && trimmedTextOverlapsRect(inner as Text, pillRect, sharedRange)) {
                  return false
                }
              } else if (inner.nodeType === 1) {
                const innerEl = inner as Element
                if (
                  !innerEl.contains(anchor) &&
                  subtreeContentOverlapsRect(
                    innerEl,
                    pillRect,
                    anchor,
                    overlayAttr,
                    getStyle,
                    getRect,
                    sharedRange
                  )
                ) {
                  return false
                }
              }
            }
            continue
          }
          if (
            subtreeContentOverlapsRect(
              el,
              pillRect,
              anchor,
              overlayAttr,
              getStyle,
              getRect,
              sharedRange
            )
          ) {
            return false
          }
        }
      }
    }

    // 3. Cross-branch hit-test probes across pillRect (catches buttons above/below, adjacent cards, logos)
    const pillW = pillRect.right - pillRect.left
    const cx = (pillRect.left + pillRect.right) / 2
    const cy = (pillRect.top + pillRect.bottom) / 2
    const samplePoints: readonly (readonly [number, number])[] = [
      [clamp(pillRect.left + 2, 0.5, vw - 0.5), clamp(cy, 0.5, vh - 0.5)],
      [clamp(pillRect.left + pillW * 0.35, 0.5, vw - 0.5), clamp(cy, 0.5, vh - 0.5)],
      [clamp(pillRect.left + pillW * 0.65, 0.5, vw - 0.5), clamp(cy, 0.5, vh - 0.5)],
      [clamp(pillRect.right - 2, 0.5, vw - 0.5), clamp(cy, 0.5, vh - 0.5)],
      [clamp(cx, 0.5, vw - 0.5), clamp(pillRect.top + 2, 0.5, vh - 0.5)],
      [clamp(cx, 0.5, vw - 0.5), clamp(pillRect.bottom - 2, 0.5, vh - 0.5)],
    ]

    for (let p = 0; p < samplePoints.length; p++) {
      const [px, py] = samplePoints[p]!
      const stack = getElementsStackAtPoint(doc, anchorRoot, px, py)
      for (let i = 0; i < stack.length; i++) {
        const hit = stack[i]!
        if (hit.hasAttribute(overlayAttr)) continue
        if (hit === anchor || anchor.contains(hit)) break

        // Transparent empty click overlays (e.g. stretched <a> card link) -> peek underneath
        if (isTransparentEmptyOverlay(hit, getStyle)) continue

        // Reached an enclosing ancestor canvas of anchor: check only direct text glyphs
        if (isAncestorCrossingShadow(hit, anchor)) {
          if (hasDirectTextOverlapping(hit, pillRect, sharedRange)) {
            return false
          }
          break
        }

        // Unrelated non-ancestor element at this point!
        if (isGraphicOrControlElement(hit)) return false
        if (hasDirectTextOverlapping(hit, pillRect, sharedRange)) return false
        if (isVisuallyDistinctBox(hit, getStyle)) return false
      }
    }

    return true
  }
}

function isVisuallyOpaqueOccluder(
  el: Element,
  getStyle: (el: Element) => CSSStyleDeclaration,
  cx: number,
  cy: number
): boolean {
  const tag = el.tagName
  if (
    tag === 'DIALOG' ||
    el.getAttribute('aria-modal') === 'true' ||
    el.getAttribute('role') === 'dialog'
  ) {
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
