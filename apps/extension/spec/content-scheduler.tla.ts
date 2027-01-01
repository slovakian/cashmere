/**
 * Formal TLA-ts specification of Cashmere's content-script lifecycle & flush scheduler
 * (apps/extension/src/content/scripts.ts):
 * - Subscribe-before-read bootstrap (`booting` -> `ready` -> `destroyed`)
 * - Paint phase (`pre_paint` -> `settling_1` -> `settling_2` -> `painted`)
 * - Explicit mutually-exclusive FlushSchedule (`idle` | `microtask` | `cooldown` | `raf`)
 * - Incremental pre-paint added-node queue (`idle` | `queued`)
 * - User-initiated `allowInline` preservation across synchronous `DOMContentLoaded` flushes
 * - Deactivation & teardown cancellation of all timers, rAFs, microtasks, and observers
 *
 * Bounds:
 * - Settings revisions bounded to 0..2
 * - Content script transitions through finite lifecycle & paint states
 *
 * Assumptions:
 * - Browser eventually executes scheduled microtasks, timers, and rAFs fairly unless cancelled
 */

type BootPhase = 'booting' | 'ready' | 'destroyed'
type PaintPhase = 'pre_paint' | 'settling_1' | 'settling_2' | 'painted'
type FlushKind = 'idle' | 'microtask' | 'cooldown' | 'raf'

const MAX_REV = 3

let bootPhase: BootPhase = 'booting'
let bootstrapReadInFlight = true
let bootstrapReadRev = 1
let paintPhase: PaintPhase = 'pre_paint'
let storedRev = 1
let storedActive = true
let appliedRev = 0
let extensionActive = true

let observerRunning = false
let flushKind: FlushKind = 'idle'
let flushAllowInline = false
let incrementalQueued = false
let annotated = false
let flushCountWhenDestroyed = 0
let droppedUserAction = false
let appliedStaleRead = false

function cancelAllScheduledWork() {
  flushKind = 'idle'
  flushAllowInline = false
  incrementalQueued = false
}

function applySettingsTransition(nextRev: number, nextActive: boolean, fromUser: boolean) {
  if (bootPhase === 'destroyed') return
  if (bootPhase === 'ready' && nextRev < appliedRev) {
    appliedStaleRead = true
    return
  }
  bootPhase = 'ready'
  appliedRev = nextRev
  extensionActive = nextActive

  if (!nextActive) {
    cancelAllScheduledWork()
    observerRunning = false
    annotated = false
    return
  }

  observerRunning = true
  scheduleFlushInternal(fromUser)
}

function scheduleFlushInternal(allowInline: boolean) {
  if (bootPhase === 'destroyed') return
  if (flushKind !== 'idle') {
    if (allowInline) {
      flushAllowInline = true
      if (flushKind === 'cooldown') {
        // Promote cooldown timer immediately to rAF on user action
        flushKind = 'raf'
      }
    }
    return
  }

  if (paintPhase !== 'painted') {
    flushKind = 'microtask'
    flushAllowInline = allowInline
    return
  }

  if (allowInline) {
    flushKind = 'raf'
    flushAllowInline = true
  } else {
    flushKind = 'cooldown'
    flushAllowInline = false
  }
}

function runFlushInternal(allowInline: boolean) {
  if (bootPhase === 'destroyed') {
    flushCountWhenDestroyed = flushCountWhenDestroyed + 1
    return
  }
  const hadAllowInline = flushKind !== 'idle' && flushAllowInline
  const effectiveAllowInline = allowInline || hadAllowInline
  if (hadAllowInline && !effectiveAllowInline) {
    droppedUserAction = true
  }
  cancelAllScheduledWork()

  if (bootPhase !== 'ready' || !extensionActive) {
    annotated = false
    return
  }
  annotated = true
}

/** @fair */
export function finishBootstrapRead() {
  if (!bootstrapReadInFlight) return
  bootstrapReadInFlight = false
  if (bootPhase === 'destroyed') return
  // Monotonic guard in scripts.ts applySettings ignores stale fast/sync reads if a
  // storage.onChanged event already applied a higher revision during boot.
  if (bootPhase === 'ready' && bootstrapReadRev < appliedRev) return
  applySettingsTransition(bootstrapReadRev, true, false)
}

export function storageToggleActive() {
  if (storedRev >= MAX_REV) return
  storedRev = storedRev + 1
  storedActive = !storedActive
  // Subscribed BEFORE async boot reads, so storage.onChanged delivers immediately
  if (bootPhase !== 'destroyed') {
    applySettingsTransition(storedRev, storedActive, true)
  }
}

export function storageUserSettingsEdit() {
  if (storedRev >= MAX_REV || !storedActive) return
  storedRev = storedRev + 1
  if (bootPhase !== 'destroyed') {
    applySettingsTransition(storedRev, storedActive, true)
  }
}

export function domContentLoaded() {
  if (bootPhase !== 'ready') return
  runFlushInternal(false)
  if (paintPhase === 'pre_paint') {
    paintPhase = 'settling_1'
  }
}

/** @fair */
export function advancePaintPhase() {
  if (bootPhase === 'destroyed') return
  if (paintPhase === 'settling_1') {
    paintPhase = 'settling_2'
  } else if (paintPhase === 'settling_2') {
    paintPhase = 'painted'
  }
}

export function observeDomMutation() {
  if (bootPhase !== 'ready' || !observerRunning) return
  if (paintPhase === 'painted') {
    incrementalQueued = true
  }
  scheduleFlushInternal(false)
}

/** @fair */
export function executeIncrementalMicrotask() {
  if (!incrementalQueued) return
  incrementalQueued = false
  if (bootPhase !== 'ready' || !extensionActive) return
  annotated = true
}

/** @fair */
export function fireCooldownTimer() {
  if (flushKind !== 'cooldown') return
  flushKind = 'raf'
}

/** @fair */
export function executeFlushCallback() {
  if (flushKind !== 'microtask' && flushKind !== 'raf') return
  const allowInline = flushAllowInline
  flushKind = 'idle'
  flushAllowInline = false
  runFlushInternal(allowInline)
}

export function teardown() {
  if (bootPhase === 'destroyed') return
  bootPhase = 'destroyed'
  cancelAllScheduledWork()
  paintPhase = 'pre_paint'
  observerRunning = false
  annotated = false
}

// --- Safety Invariants ---

/** Synchronous DOMContentLoaded or background flushes never drop a pending user allowInline flag. */
export const neverDropPendingUserAction = () => !droppedUserAction

/** After teardown, no scheduled flush callback ever executes or mutates annotations. */
export const noDanglingCallbacksAfterDestroy = () =>
  flushCountWhenDestroyed === 0 &&
  (bootPhase !== 'destroyed' ||
    (flushKind === 'idle' &&
      !flushAllowInline &&
      !incrementalQueued &&
      !observerRunning &&
      !annotated))

/** Whenever extension is inactive (after bootstrap), no timers/rAFs/microtasks, observer, or annotations remain. */
export const inactiveLeavesNoPendingWork = () =>
  bootPhase !== 'ready' ||
  extensionActive ||
  (flushKind === 'idle' &&
    !flushAllowInline &&
    !incrementalQueued &&
    !observerRunning &&
    !annotated)

/** Pending allowInline flag can never be set when scheduler is idle. */
export const idleNeverHoldsAllowInline = () => flushKind !== 'idle' || !flushAllowInline

/** Applied revision never exceeds stored revision, and stale reads never regress state. */
export const monotonicAppliedRevision = () => !appliedStaleRead && appliedRev <= storedRev

// --- Liveness Properties ---

const schedulerSettled = () => flushKind === 'idle' && !incrementalQueued

/**
 * Response liveness: any scheduled flush or incremental microtask eventually settles
 * (either executes or is cancelled by deactivation/teardown).
 * @leadsTo schedulerSettled
 */
export const scheduledWorkEventuallySettles = () => flushKind !== 'idle' || incrementalQueued
