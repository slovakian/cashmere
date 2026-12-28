/**
 * Formal TLA-ts specification of Cashmere's floating Cost Annotation visibility,
 * dual-layer scroll lockstep (document-space vs viewport-fixed), overflow container
 * clipping, viewport-edge culling, opaque-occluder hiding, and disconnect pruning.
 *
 * Bounds:
 * - 1 representative floating-pill anchor with finite geometry/environment states:
 *   - `anchorConnected`: boolean (can be disconnected from DOM)
 *   - `anchorLayer`: 'doc' | 'fixed'
 *   - `anchorPos`: 0..2 (bounded document/viewport coordinate slot)
 *   - `inViewport`: boolean
 *   - `clippedByOverflow`: boolean
 *   - `occludedByOverlay`: boolean
 * - Pending reposition coalescing flag (`repositionPending`) representing microtask/rAF
 *
 * Assumptions:
 * - Root document scroll moves document-layer pills synchronously in hardware compositor
 *   without requiring JS writes for unchanged document coordinates; scroll/resize/mutation
 *   events trigger `scheduleReposition`, and browser executes scheduled microtask/rAF fairly.
 */

type Layer = 'doc' | 'fixed'

const MAX_POS = 2

// Ground-truth DOM / layout state of the anchor
let anchorConnected = true
let anchorLayer: Layer = 'doc'
let anchorPos = 1
let inViewport = true
let clippedByOverflow = false
let occludedByOverlay = false

// Rendered floating pill state inside Shadow DOM overlay
let pillMounted = true
let pillVisible = false
let pillLayer: Layer = 'doc'
let pillPos = 0

// Coalesced microtask / rAF reposition flag
let repositionPending = true

function shouldBeVisible(): boolean {
  return anchorConnected && inViewport && !clippedByOverflow && !occludedByOverlay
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
    repositionPending = false
    return
  }

  if (!shouldBeVisible()) {
    pillVisible = false
    repositionPending = false
    return
  }

  pillMounted = true
  pillVisible = true
  pillLayer = anchorLayer
  pillPos = anchorPos
  repositionPending = false
}

// --- Safety Invariants ---

/** No zombie pills: once settled, a pill is never visible when disconnected, off-screen, clipped, or occluded. */
export const noZombieFloatingPills = () =>
  repositionPending || (pillVisible === shouldBeVisible())

/** Disconnected anchors never leave mounted orphan pills once settled. */
export const noOrphanDisconnectedPills = () =>
  repositionPending || anchorConnected || (!pillMounted && !pillVisible)

/** Once settled, every visible pill matches its anchor's current layer and coordinate slot. */
export const visiblePillMatchesAnchorGeometry = () =>
  repositionPending || !pillVisible || (pillLayer === anchorLayer && pillPos === anchorPos)

/** A pill can never be visible while unmounted. */
export const visibleImpliesMounted = () => !pillVisible || pillMounted

// --- Liveness Properties ---

const settled = () => !repositionPending

/**
 * Response liveness: any scroll, overflow clip, occlusion, layout shift, or disconnect
 * eventually settles to a consistent pill state.
 * @leadsTo settled
 */
export const repositionEventuallySettles = () => repositionPending
