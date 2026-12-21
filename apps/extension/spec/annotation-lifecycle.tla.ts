/**
 * Formal TLA-ts specification of Cashmere's pre-paint DOM annotation lifecycle,
 * SPA hydration & re-render safety, MutationObserver self-mutation guard,
 * and zero-CLS cramped-container fallback.
 *
 * Bounds:
 * - 2 representative price slots:
 *   - Slot A: standard flow container (cramped = false)
 *   - Slot B: cramped / overflow-hidden / shift-sensitive container (cramped = true)
 * - Price versions bounded to 0..2 per slot
 * - Display modes: 'inline' | 'floating' | 'replace' | 'hover'
 *
 * Assumptions:
 * - Content script runs at document_start (painted starts false)
 * - Annotations use data-cashmere-* attributes + CSS ::after or a top-level Shadow DOM
 *   floating layer, never mutating framework-owned Text nodes
 * - Browser runs scheduled microtask / rAF flush fairly when observerPending is true
 */

type DisplayMode = 'inline' | 'floating' | 'replace' | 'hover'
type Placement = 'none' | 'inline' | 'floating'

const MAX_PRICE_VER = 2

let painted = false
let hydrated = false
let extensionActive = true
let displayMode: DisplayMode = 'inline'
let observerPending = false
let layoutShifted = false

// Slot A: non-cramped container (e.g. product title/price row)
let aPresent = true
let aPriceVer = 1
let aAnnotatedVer = 0
let aPlacement: Placement = 'none'
let aAnnotationCount = 0
let aTextNodeMutated = false

// Slot B: cramped / overflow-hidden / tight inline container
let bPresent = true
let bPriceVer = 1
let bAnnotatedVer = 0
let bPlacement: Placement = 'none'
let bAnnotationCount = 0
let bTextNodeMutated = false

// Trigger initial pre-paint scan when document starts parsing prices
let initialized = false

function choosePlacement(mode: DisplayMode, cramped: boolean, isPainted: boolean, wasInline: boolean): Placement {
  if (mode === 'floating' || mode === 'hover') {
    return 'floating'
  }
  // Cramped containers ALWAYS fall back to out-of-flow floating badge (ADR 0003)
  if (cramped) {
    return 'floating'
  }
  // Post-paint insertion into a flow element that wasn't already inline pre-paint
  // falls back to out-of-flow floating to guarantee CLS = 0
  if (isPainted && !wasInline) {
    return 'floating'
  }
  return 'inline'
}

/** @fair */
export function initialPrePaintScan() {
  if (initialized) return
  initialized = true
  observerPending = true
}

export function firstPaint() {
  if (painted) return
  painted = true
}

export function frameworkHydrate() {
  if (hydrated) return
  hydrated = true
}

export function updatePriceA() {
  if (!aPresent || aPriceVer >= MAX_PRICE_VER) return
  aPriceVer = aPriceVer + 1
  observerPending = true
}

export function removePriceA() {
  if (!aPresent) return
  aPresent = false
  observerPending = true
}

export function updatePriceB() {
  if (!bPresent || bPriceVer >= MAX_PRICE_VER) return
  bPriceVer = bPriceVer + 1
  observerPending = true
}

export function removePriceB() {
  if (!bPresent) return
  bPresent = false
  observerPending = true
}

export function changeDisplayMode(next: DisplayMode) {
  if (displayMode === next) return
  displayMode = next
  observerPending = true
}

export function toggleExtensionActive() {
  extensionActive = !extensionActive
  observerPending = true
}

/** @fair */
export function flushAnnotations() {
  if (!observerPending) return

  if (!extensionActive) {
    aPlacement = 'none'
    aAnnotationCount = 0
    aAnnotatedVer = 0
    bPlacement = 'none'
    bAnnotationCount = 0
    bAnnotatedVer = 0
    observerPending = false
    return
  }

  // Slot A (non-cramped)
  if (!aPresent) {
    aPlacement = 'none'
    aAnnotationCount = 0
    aAnnotatedVer = 0
  } else {
    const nextA = choosePlacement(displayMode, false, painted, aPlacement === 'inline')
    // Detect if an illegal post-paint inline insertion ever happened
    if (painted && nextA === 'inline' && aPlacement !== 'inline') {
      layoutShifted = true
    }
    aPlacement = nextA
    aAnnotationCount = 1
    aAnnotatedVer = aPriceVer
  }

  // Slot B (cramped)
  if (!bPresent) {
    bPlacement = 'none'
    bAnnotationCount = 0
    bAnnotatedVer = 0
  } else {
    const nextB = choosePlacement(displayMode, true, painted, bPlacement === 'inline')
    if (nextB === 'inline') {
      layoutShifted = true
    }
    bPlacement = nextB
    bAnnotationCount = 1
    bAnnotatedVer = bPriceVer
  }

  // Self-mutation guard: writing our own data-cashmere-* / shadow overlay clears pending
  // without scheduling another mutation cycle.
  observerPending = false
}

// --- Safety Invariants ---

/** Zero layout shift: no cramped container or post-paint new inline flow insertion ever shifts layout. */
export const zeroLayoutShift = () => !layoutShifted

/** Cramped containers never receive inline flow placement. */
export const crampedNeverInline = () => bPlacement !== 'inline'

/** Never double-annotate any price node. */
export const neverDoubleAnnotate = () => aAnnotationCount <= 1 && bAnnotationCount <= 1

/** Never mutate framework-owned Text nodes (prevents React/Vue/Next.js hydration mismatches). */
export const neverMutateFrameworkTextNodes = () => !aTextNodeMutated && !bTextNodeMutated

/** Removed prices and disabled extension leave zero orphan annotations once flushed. */
export const noOrphanAnnotations = () =>
  observerPending ||
  ((!extensionActive ? aAnnotationCount === 0 && bAnnotationCount === 0 : true) &&
    (!aPresent ? aAnnotationCount === 0 && aPlacement === 'none' : true) &&
    (!bPresent ? bAnnotationCount === 0 && bPlacement === 'none' : true))

/** Once flushed while active, present prices always match their latest version. */
export const activePresentPricesUpToDate = () =>
  !initialized ||
  observerPending ||
  !extensionActive ||
  ((!aPresent || (aAnnotationCount === 1 && aAnnotatedVer === aPriceVer)) &&
    (!bPresent || (bAnnotationCount === 1 && bAnnotatedVer === bPriceVer)))

// --- Liveness Properties ---

/** @eventually */
export const scanEventuallyInitializes = () => initialized

/** Helper predicate target for response liveness (not a state invariant). */
const workFlushed = () => !observerPending

/**
 * Response liveness: whenever a DOM mutation, mode change, or toggle marks
 * work pending, the coalesced flush eventually completes (even under repeated user edits).
 * @leadsTo workFlushed
 */
export const pendingWorkEventuallyFlushes = () => observerPending
