/**
 * Formal TLA-ts specification of Cashmere's pre-paint DOM annotation lifecycle,
 * per-node pre-paint dynamic insertion (e.g. async BNPL/SPA widgets),
 * SPA hydration & re-render safety, MutationObserver self-mutation guard,
 * zero-CLS cramped-container fallback, and configurable TightSpaceBehavior.
 *
 * Bounds:
 * - 2 representative price slots:
 *   - Slot A: standard flow container (cramped = false), may be dynamically added
 *     post-first-paint as an unpainted node and painted on a later frame
 *   - Slot B: cramped / overflow-hidden / author-::after container (cramped = true)
 * - Price versions bounded to 0..2 per slot
 * - Display modes: 'inline' | 'floating' | 'replace' | 'hover'
 * - Tight-space behaviors: 'hover' | 'floating' | 'hide'
 *
 * Assumptions:
 * - Content script runs at document_start (painted starts false)
 * - Newly inserted MutationObserver nodes are flushed in a microtask before browser paint
 * - Annotations use data-cashmere-* attributes + CSS ::after (Light DOM & adopted Shadow DOM)
 *   or a top-level Shadow DOM floating layer, never mutating framework-owned Text nodes
 * - Browser runs scheduled microtask / rAF flush fairly when observerPending is true
 */

type DisplayMode = 'inline' | 'floating' | 'replace' | 'hover'
type TightSpaceBehavior = 'hover' | 'floating' | 'hide'
type Placement = 'none' | 'inline' | 'floating' | 'hover'

const MAX_PRICE_VER = 2

let painted = false
let hydrated = false
let extensionActive = true
let displayMode: DisplayMode = 'inline'
let tightSpaceBehavior: TightSpaceBehavior = 'hover'
let observerPending = false
let layoutShifted = false

// Slot A: non-cramped container (e.g. product price or dynamically mounted BNPL inline span)
let aPresent = true
let aNodePainted = false
let aPriceVer = 1
let aAnnotatedVer = 0
let aPlacement: Placement = 'none'
let aAnnotationCount = 0
let aTextNodeMutated = false

// Slot B: cramped / overflow-hidden / author-::after container
let bPresent = true
let bPriceVer = 1
let bAnnotatedVer = 0
let bPlacement: Placement = 'none'
let bAnnotationCount = 0
let bTextNodeMutated = false

// Trigger initial pre-paint scan when document starts parsing prices
let initialized = false

function choosePlacement(
  mode: DisplayMode,
  tightSpace: TightSpaceBehavior,
  cramped: boolean,
  nodePainted: boolean,
  wasInline: boolean
): Placement {
  if (mode === 'hover') {
    return 'hover'
  }
  if (mode === 'floating') {
    return 'floating'
  }
  // Cramped containers or already-painted nodes that weren't inline pre-paint
  // NEVER take inline placement (guarantees zero layout shift / zero clipping).
  if (cramped || (nodePainted && !wasInline)) {
    if (tightSpace === 'hide') return 'none'
    if (tightSpace === 'floating') return 'floating'
    return 'hover'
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
  if (aPresent) aNodePainted = true
}

/** Browser paints any newly inserted Slot A element on the next rendering frame. */
export function paintInsertedNodeA() {
  if (!painted || !aPresent || aNodePainted) return
  aNodePainted = true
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
  aNodePainted = false
  observerPending = true
}

/** Dynamically mount a fresh unpainted price element (e.g. Klarna/Afterpay widget or SPA card). */
export function insertFreshPriceA() {
  if (!painted || aPresent || aPriceVer >= MAX_PRICE_VER) return
  aPresent = true
  aNodePainted = false
  aPriceVer = aPriceVer + 1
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

export function changeTightSpaceBehavior(next: TightSpaceBehavior) {
  if (tightSpaceBehavior === next) return
  tightSpaceBehavior = next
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
    const nextA = choosePlacement(
      displayMode,
      tightSpaceBehavior,
      false,
      aNodePainted,
      aPlacement === 'inline'
    )
    // Detect if an illegal inline insertion ever happened on an already-painted node
    if (aNodePainted && nextA === 'inline' && aPlacement !== 'inline') {
      layoutShifted = true
    }
    aPlacement = nextA
    aAnnotationCount = nextA === 'none' ? 0 : 1
    aAnnotatedVer = nextA === 'none' ? 0 : aPriceVer
  }

  // Slot B (cramped)
  if (!bPresent) {
    bPlacement = 'none'
    bAnnotationCount = 0
    bAnnotatedVer = 0
  } else {
    const nextB = choosePlacement(
      displayMode,
      tightSpaceBehavior,
      true,
      painted,
      bPlacement === 'inline'
    )
    if (nextB === 'inline') {
      layoutShifted = true
    }
    bPlacement = nextB
    bAnnotationCount = nextB === 'none' ? 0 : 1
    bAnnotatedVer = nextB === 'none' ? 0 : bPriceVer
  }

  // Self-mutation guard: writing our own data-cashmere-* / shadow overlay clears pending
  // without scheduling another mutation cycle.
  observerPending = false
}

// --- Safety Invariants ---

/** Zero layout shift: no cramped container or already-painted new inline flow insertion ever shifts layout. */
export const zeroLayoutShift = () => !layoutShifted

/** Cramped containers never receive inline flow placement. */
export const crampedNeverInline = () => bPlacement !== 'inline'

/** When user selects 'hide' for tight spaces in inline/replace mode, cramped slots stay clean. */
export const hidePolicyKeepsCrampedClean = () =>
  observerPending ||
  !extensionActive ||
  (displayMode !== 'inline' && displayMode !== 'replace') ||
  tightSpaceBehavior !== 'hide' ||
  (bPlacement === 'none' && bAnnotationCount === 0)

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

/** Once flushed while active, any annotated price matches its latest version (and non-hidden prices are annotated). */
export const activePresentPricesUpToDate = () =>
  !initialized ||
  observerPending ||
  !extensionActive ||
  ((!aPresent ||
    aPlacement === 'none' ||
    (aAnnotationCount === 1 && aAnnotatedVer === aPriceVer)) &&
    (!bPresent ||
      bPlacement === 'none' ||
      (bAnnotationCount === 1 && bAnnotatedVer === bPriceVer)))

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
