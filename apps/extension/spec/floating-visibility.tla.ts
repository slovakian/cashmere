/**
 * Formal TLA-ts specification of Cashmere's floating Cost Annotation visibility,
 * content-collision avoidance (never covering surrounding text/UI), crowded fallback
 * (`hover` / `floating` / `hide`), hover tooltip overlay lifecycle & live text sync,
 * dual-layer scroll lockstep (document-space vs viewport-fixed), overflow container
 * clipping, viewport-edge culling, opaque-occluder hiding, listener binding hygiene,
 * and disconnect/clearAll pruning.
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
 *   - `costVer`: 1..2 (represents live wage/price update changing pill & hover text)
 * - Explicit `repositionSchedule`: 'idle' | 'microtask' | 'raf'
 * - Explicit hover overlay & listener binding state (`hoverTooltipOpen`, `hoverTooltipVer`,
 *   `hoverListenersBound`, `scrollListenersBound`)
 *
 * Assumptions:
 * - Root document scroll moves document-layer pills synchronously in hardware compositor
 *   without requiring JS writes for unchanged document coordinates; scroll/resize/mutation
 *   events schedule microtask/rAF reposition, and browser executes scheduled work fairly.
 */

type Layer = 'doc' | 'fixed'
type TightSpaceBehavior = 'hover' | 'floating' | 'hide'
type RepositionKind = 'idle' | 'microtask' | 'raf'

const MAX_POS = 2
const MAX_COST_VER = 2

// Ground-truth DOM / layout state of the anchor
let anchorConnected = true
let anchorLayer: Layer = 'doc'
let anchorPos = 1
let inViewport = true
let clippedByOverflow = false
let occludedByOverlay = false
let slotsCrowded = false
let tightSpaceBehavior: TightSpaceBehavior = 'hover'
let costVer = 1

// Rendered floating pill & crowded hover-cue state
let pillMounted = true
let pillVisible = false
let hoverCueActive = false
let pillLayer: Layer = 'doc'
let pillPos = 0

// Explicit hover tooltip overlay & subscription state (CostAnnotator.hoverState & syncSubscriptions)
let hoverTooltipOpen = false
let hoverTooltipVer = 0
let hoverListenersBound = false
let scrollListenersBound = true

// Coalesced microtask / rAF reposition scheduler state
let repositionSchedule: RepositionKind = 'microtask'

function isAnchorVisiblyExposed(): boolean {
  return anchorConnected && inViewport && !clippedByOverflow && !occludedByOverlay
}

function shouldShowPill(): boolean {
  return isAnchorVisiblyExposed() && !slotsCrowded
}

function shouldShowHoverCue(): boolean {
  return isAnchorVisiblyExposed() && slotsCrowded && tightSpaceBehavior !== 'hide'
}

function syncSubscriptions() {
  hoverListenersBound = hoverCueActive
  if (!hoverCueActive) {
    hoverTooltipOpen = false
    hoverTooltipVer = 0
  }
  scrollListenersBound = pillMounted || hoverTooltipOpen
}

function scheduleSync() {
  repositionSchedule = 'microtask'
}

function scheduleFrame() {
  if (repositionSchedule === 'idle') {
    repositionSchedule = 'raf'
  }
}

export function scrollViewportOut() {
  if (!anchorConnected || !inViewport) return
  inViewport = false
  scheduleSync()
}

export function scrollViewportIn() {
  if (!anchorConnected || inViewport) return
  inViewport = true
  scheduleSync()
}

export function clipInOverflowContainer() {
  if (!anchorConnected || clippedByOverflow) return
  clippedByOverflow = true
  scheduleSync()
}

export function unclipFromOverflowContainer() {
  if (!anchorConnected || !clippedByOverflow) return
  clippedByOverflow = false
  scheduleSync()
}

export function occludeWithStickyOrModal() {
  if (!anchorConnected || occludedByOverlay) return
  occludedByOverlay = true
  scheduleFrame()
}

export function clearOcclusion() {
  if (!anchorConnected || !occludedByOverlay) return
  occludedByOverlay = false
  scheduleFrame()
}

export function crowdSurroundingText() {
  if (!anchorConnected || slotsCrowded) return
  slotsCrowded = true
  scheduleFrame()
}

export function clearSurroundingText() {
  if (!anchorConnected || !slotsCrowded) return
  slotsCrowded = false
  scheduleFrame()
}

export function changeTightSpaceBehavior(next: TightSpaceBehavior) {
  if (tightSpaceBehavior === next) return
  tightSpaceBehavior = next
  scheduleFrame()
}

export function updateCostVersion() {
  if (!anchorConnected || costVer >= MAX_COST_VER) return
  costVer = costVer + 1
  // Mirrors CostAnnotator.syncActiveHoverTarget() updating open hover tooltip text live
  if (hoverTooltipOpen) {
    hoverTooltipVer = costVer
  }
  scheduleFrame()
}

export function pointerOverCrowdedAnchor() {
  if (!hoverListenersBound || !hoverCueActive || hoverTooltipOpen) return
  hoverTooltipOpen = true
  hoverTooltipVer = costVer
  syncSubscriptions()
}

export function pointerOutOrEscape() {
  if (!hoverTooltipOpen) return
  hoverTooltipOpen = false
  hoverTooltipVer = 0
  syncSubscriptions()
}

export function moveAnchorViaLayoutShift() {
  if (!anchorConnected || anchorPos >= MAX_POS) return
  anchorPos = anchorPos + 1
  scheduleFrame()
}

export function switchAnchorLayer() {
  if (!anchorConnected) return
  anchorLayer = anchorLayer === 'doc' ? 'fixed' : 'doc'
  scheduleFrame()
}

export function disconnectAnchor() {
  if (!anchorConnected) return
  anchorConnected = false
  scheduleFrame()
}

/** @fair */
export function runRepositionPass() {
  if (repositionSchedule === 'idle') return
  repositionSchedule = 'idle'

  if (!anchorConnected) {
    pillMounted = false
    pillVisible = false
    hoverCueActive = false
    hoverTooltipOpen = false
    hoverTooltipVer = 0
    syncSubscriptions()
    return
  }

  if (!isAnchorVisiblyExposed()) {
    pillVisible = false
    hoverCueActive = false
    hoverTooltipOpen = false
    hoverTooltipVer = 0
    syncSubscriptions()
    return
  }

  if (slotsCrowded) {
    pillVisible = false
    hoverCueActive = tightSpaceBehavior !== 'hide'
    if (!hoverCueActive) {
      hoverTooltipOpen = false
      hoverTooltipVer = 0
    } else if (hoverTooltipOpen) {
      hoverTooltipVer = costVer
    }
    syncSubscriptions()
    return
  }

  pillMounted = true
  pillVisible = true
  hoverCueActive = false
  hoverTooltipOpen = false
  hoverTooltipVer = 0
  pillLayer = anchorLayer
  pillPos = anchorPos
  syncSubscriptions()
}

// --- Safety Invariants ---

/** Never cover text: once settled, a floating pill is never visible when surrounding slots collide. */
export const neverCoverSurroundingText = () =>
  repositionSchedule !== 'idle' || !(pillVisible && slotsCrowded)

/** No zombie pills: once settled, a pill is visible iff anchor is exposed and has an unobstructed slot. */
export const noZombieFloatingPills = () =>
  repositionSchedule !== 'idle' || pillVisible === shouldShowPill()

/** Crowded hover fallback activates iff anchor is exposed, crowded, and user did not choose 'hide'. */
export const crowdedHoverMatchesPolicy = () =>
  repositionSchedule !== 'idle' || hoverCueActive === shouldShowHoverCue()

/** Never display both a floating pill and a crowded hover cue simultaneously. */
export const mutuallyExclusivePillAndHoverCue = () => !(pillVisible && hoverCueActive)

/** Hover tooltip is only open while the anchor has an active hover cue, and never shows stale text. */
export const hoverTooltipAlwaysValidAndFresh = () =>
  !hoverTooltipOpen || (hoverCueActive && hoverTooltipVer === costVer)

/** Listener bindings strictly match active overlay state (zero leaked scroll/hover listeners after prune). */
export const listenersMatchOverlayState = () =>
  repositionSchedule !== 'idle' ||
  (hoverListenersBound === hoverCueActive &&
    scrollListenersBound === (pillMounted || hoverTooltipOpen))

/** Disconnected anchors never leave mounted orphan pills, hover cues, or open tooltips once settled. */
export const noOrphanDisconnectedPills = () =>
  repositionSchedule !== 'idle' ||
  anchorConnected ||
  (!pillMounted && !pillVisible && !hoverCueActive && !hoverTooltipOpen && !scrollListenersBound)

/** Once settled, every visible pill matches its anchor's current layer and coordinate slot. */
export const visiblePillMatchesAnchorGeometry = () =>
  repositionSchedule !== 'idle' || !pillVisible || (pillLayer === anchorLayer && pillPos === anchorPos)

/** A pill can never be visible while unmounted. */
export const visibleImpliesMounted = () => !pillVisible || pillMounted

// --- Liveness Properties ---

const settled = () => repositionSchedule === 'idle'

/**
 * Response liveness: any scroll, overflow clip, occlusion, text crowding, policy change,
 * layout shift, or disconnect eventually settles to a consistent pill & listener state.
 * @leadsTo settled
 */
export const repositionEventuallySettles = () => repositionSchedule !== 'idle'
