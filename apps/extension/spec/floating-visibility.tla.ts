/**
 * Formal TLA-ts specification of Cashmere's floating Cost Annotation visibility,
 * content-collision avoidance (never covering surrounding text/UI), crowded fallback
 * (`hover` / `floating` / `hide`), dual-layer scroll lockstep (document-space vs
 * viewport-fixed), overflow container clipping, viewport-edge culling, opaque-occluder
 * hiding, and disconnect pruning.
 *
 * Bounds:
 * - 1 representative floating-pill anchor with finite geometry/environment states:
 *   - `anchorConnected`: boolean (can be disconnected from DOM)
 *   - `anchorLayer`: 'doc' | 'fixed'
 *   - `anchorPos`: 0..2 (bounded document/viewport coordinate slot)
 *   - `inViewport`: boolean
 *   - `clippedByOverflow`: boolean
 *   - `occludedByOverlay`: boolean
 *   - `slotsCrowded`: boolean (all permitted floating slots collide with surrounding text/UI)
 *   - `tightSpaceBehavior`: 'hover' | 'floating' | 'hide'
 * - Pending reposition coalescing flag (`repositionPending`) representing microtask/rAF
 *
 * Assumptions:
 * - Root document scroll moves document-layer pills synchronously in hardware compositor
 *   without requiring JS writes for unchanged document coordinates; scroll/resize/mutation
 *   events trigger `scheduleReposition`, and browser executes scheduled microtask/rAF fairly.
 */

type Layer = 'doc' | 'fixed'
type TightSpaceBehavior = 'hover' | 'floating' | 'hide'

const MAX_POS = 2

// Ground-truth DOM / layout state of the anchor
let anchorConnected = true
let anchorLayer: Layer = 'doc'
let anchorPos = 1
let inViewport = true
let clippedByOverflow = false
let occludedByOverlay = false
let slotsCrowded = false
let tightSpaceBehavior: TightSpaceBehavior = 'hover'

// Rendered floating pill & crowded hover-cue state
let pillMounted = true
let pillVisible = false
let hoverCueActive = false
let pillLayer: Layer = 'doc'
let pillPos = 0

// Coalesced microtask / rAF reposition flag
let repositionPending = true

function isAnchorVisiblyExposed(): boolean {
  return anchorConnected && inViewport && !clippedByOverflow && !occludedByOverlay
}

function shouldShowPill(): boolean {
  return isAnchorVisiblyExposed() && !slotsCrowded
}

function shouldShowHoverCue(): boolean {
  return isAnchorVisiblyExposed() && slotsCrowded && tightSpaceBehavior !== 'hide'
}

export function scrollViewportOut() {
  if (!anchorConnected || !inViewport) return
  inViewport = false
  repositionPending = true
}

export function scrollViewportIn() {
  if (!anchorConnected || inViewport) return
  inViewport = true
  repositionPending = true
}

export function clipInOverflowContainer() {
  if (!anchorConnected || clippedByOverflow) return
  clippedByOverflow = true
  repositionPending = true
}

export function unclipFromOverflowContainer() {
  if (!anchorConnected || !clippedByOverflow) return
  clippedByOverflow = false
  repositionPending = true
}

export function occludeWithStickyOrModal() {
  if (!anchorConnected || occludedByOverlay) return
  occludedByOverlay = true
  repositionPending = true
}

export function clearOcclusion() {
  if (!anchorConnected || !occludedByOverlay) return
  occludedByOverlay = false
  repositionPending = true
}

export function crowdSurroundingText() {
  if (!anchorConnected || slotsCrowded) return
  slotsCrowded = true
  repositionPending = true
}

export function clearSurroundingText() {
  if (!anchorConnected || !slotsCrowded) return
  slotsCrowded = false
  repositionPending = true
}

export function changeTightSpaceBehavior(next: TightSpaceBehavior) {
  if (tightSpaceBehavior === next) return
  tightSpaceBehavior = next
  repositionPending = true
}

export function moveAnchorViaLayoutShift() {
  if (!anchorConnected || anchorPos >= MAX_POS) return
  anchorPos = anchorPos + 1
  repositionPending = true
}

export function switchAnchorLayer() {
  if (!anchorConnected) return
  anchorLayer = anchorLayer === 'doc' ? 'fixed' : 'doc'
  repositionPending = true
}

export function disconnectAnchor() {
  if (!anchorConnected) return
  anchorConnected = false
  repositionPending = true
}

/** @fair */
export function runRepositionPass() {
  if (!repositionPending) return

  if (!anchorConnected) {
    pillMounted = false
    pillVisible = false
    hoverCueActive = false
    repositionPending = false
    return
  }

  if (!isAnchorVisiblyExposed()) {
    pillVisible = false
    hoverCueActive = false
    repositionPending = false
    return
  }

  if (slotsCrowded) {
    pillVisible = false
    hoverCueActive = tightSpaceBehavior !== 'hide'
    repositionPending = false
    return
  }

  pillMounted = true
  pillVisible = true
  hoverCueActive = false
  pillLayer = anchorLayer
  pillPos = anchorPos
  repositionPending = false
}

// --- Safety Invariants ---

/** Never cover text: once settled, a floating pill is never visible when surrounding slots collide. */
export const neverCoverSurroundingText = () =>
  repositionPending || !(pillVisible && slotsCrowded)

/** No zombie pills: once settled, a pill is visible iff anchor is exposed and has an unobstructed slot. */
export const noZombieFloatingPills = () =>
  repositionPending || pillVisible === shouldShowPill()

/** Crowded hover fallback activates iff anchor is exposed, crowded, and user did not choose 'hide'. */
export const crowdedHoverMatchesPolicy = () =>
  repositionPending || hoverCueActive === shouldShowHoverCue()

/** Never display both a floating pill and a crowded hover cue simultaneously. */
export const mutuallyExclusivePillAndHoverCue = () => !(pillVisible && hoverCueActive)

/** Disconnected anchors never leave mounted orphan pills or hover cues once settled. */
export const noOrphanDisconnectedPills = () =>
  repositionPending || anchorConnected || (!pillMounted && !pillVisible && !hoverCueActive)

/** Once settled, every visible pill matches its anchor's current layer and coordinate slot. */
export const visiblePillMatchesAnchorGeometry = () =>
  repositionPending || !pillVisible || (pillLayer === anchorLayer && pillPos === anchorPos)

/** A pill can never be visible while unmounted. */
export const visibleImpliesMounted = () => !pillVisible || pillMounted

// --- Liveness Properties ---

const settled = () => !repositionPending

/**
 * Response liveness: any scroll, overflow clip, occlusion, text crowding, policy change,
 * layout shift, or disconnect eventually settles to a consistent pill state.
 * @leadsTo settled
 */
export const repositionEventuallySettles = () => repositionPending
