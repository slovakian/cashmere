/**
 * Formal TLA-ts specification of Cashmere's settings, Effective Wage onboarding,
 * global toggle / keyboard command, Site Override, dual storage (`storage.sync` +
 * `storage.local` fast mirror & fallback), monotonic toolbar badge sync, and
 * subscribe-before-read multi-tab convergence.
 *
 * Bounds:
 * - 2 tabs: tabA (commerce page, autoDetected = true), tabB (non-commerce page, autoDetected = false)
 * - Revisions bounded to 0..3 so state space stays finite while exploring all orderings
 * - Dual storage areas (`sync` and `local`) where `sync` can degrade/fail independently
 *   and `mirrorLocalSettings` reconciles `local` monotonically without ever regressing it
 *
 * Assumptions:
 * - `mutateSettings` serializes read-modify-write mutations through a queue in `browser.ts`
 * - Content scripts and popup register `storage.onChanged` BEFORE initial async reads
 * - Browser delivers storage.onChanged notifications fairly to open tabs and background worker
 */

type WageState = 'unset' | 'set'
type SiteOverride = 'auto' | 'force_on' | 'force_off'
type BadgeState = 'setup' | 'off' | 'active'
type StorageBackend = 'sync' | 'local'

const MAX_REV = 3

// Authoritative persisted state (`storage.sync` + mirrored `storage.local`)
let backend: StorageBackend = 'sync'
let storedWage: WageState = 'unset'
let storedEnabled = true
let storedOverrideA: SiteOverride = 'auto'
let storedOverrideB: SiteOverride = 'auto'
let storedRev = 0
let localMirrorRev = 0

// Tab A: commerce page (autoDetected = true), starts subscribed before async boot read
let tabARev = 0
let tabAActive = false
let tabAAnnotated = false

// Tab B: non-commerce page (autoDetected = false), starts subscribed before async boot read
let tabBRev = 0
let tabBActive = false
let tabBAnnotated = false

// Background toolbar badge state (monotonic revision guard in updateToolbarBadge)
let badgeRev = 0
let badge: BadgeState = 'setup'

// Tracks whether any stale write or mirror ever regressed local storage or badge
let localRegressed = false
let badgeRegressed = false

function expectedActive(
  wage: WageState,
  enabled: boolean,
  override: SiteOverride,
  autoDetected: boolean
): boolean {
  if (wage === 'unset') return false
  if (!enabled) return false
  if (override === 'force_off') return false
  if (override === 'force_on') return true
  return autoDetected
}

function expectedBadge(wage: WageState, enabled: boolean): BadgeState {
  if (wage === 'unset') return 'setup'
  if (!enabled) return 'off'
  return 'active'
}

export function setEffectiveWage() {
  if (storedRev >= MAX_REV) return
  if (storedWage === 'set') return
  storedWage = 'set'
  storedRev = storedRev + 1
  // Serialized writeSettings writes both sync (if healthy) and local
  localMirrorRev = storedRev
}

export function clearEffectiveWage() {
  if (storedRev >= MAX_REV) return
  if (storedWage === 'unset') return
  storedWage = 'unset'
  storedRev = storedRev + 1
  localMirrorRev = storedRev
}

export function toggleGlobalEnabled() {
  if (storedRev >= MAX_REV) return
  storedEnabled = !storedEnabled
  storedRev = storedRev + 1
  localMirrorRev = storedRev
}

export function setOverrideTabA(override: SiteOverride) {
  if (storedRev >= MAX_REV) return
  if (storedOverrideA === override) return
  storedOverrideA = override
  storedRev = storedRev + 1
  localMirrorRev = storedRev
}

export function setOverrideTabB(override: SiteOverride) {
  if (storedRev >= MAX_REV) return
  if (storedOverrideB === override) return
  storedOverrideB = override
  storedRev = storedRev + 1
  localMirrorRev = storedRev
}

/** Remote device updates storage.sync ahead of this device's storage.local. */
export function remoteSyncToggleEnabled() {
  if (backend !== 'sync' || storedRev >= MAX_REV) return
  storedEnabled = !storedEnabled
  storedRev = storedRev + 1
  // localMirrorRev lags until monotonic mirrorLocalSettings catches up
}

/** @fair */
export function mirrorSyncToLocal() {
  if (localMirrorRev >= storedRev) return
  const prevLocal = localMirrorRev
  // Monotonic guard inside mirrorLocalSettings ensures localMirrorRev never decreases
  if (storedRev < prevLocal) {
    localRegressed = true
    return
  }
  localMirrorRev = storedRev
}

export function fallbackSyncToLocal() {
  if (backend === 'local') return
  // On storage.sync quota/availability error, local fallback retains the latest mirrored revision
  if (localMirrorRev < storedRev) {
    localMirrorRev = storedRev
  }
  backend = 'local'
}

/** @fair */
export function deliverToTabA() {
  if (tabARev >= storedRev) return
  tabARev = storedRev
  tabAActive = expectedActive(storedWage, storedEnabled, storedOverrideA, true)
  tabAAnnotated = tabAActive
}

/** @fair */
export function deliverToTabB() {
  if (tabBRev >= storedRev) return
  tabBRev = storedRev
  tabBActive = expectedActive(storedWage, storedEnabled, storedOverrideB, false)
  tabBAnnotated = tabBActive
}

/** @fair */
export function deliverToBadge() {
  if (badgeRev >= storedRev) return
  if (storedRev < badgeRev) {
    badgeRegressed = true
    return
  }
  badgeRev = storedRev
  badge = expectedBadge(storedWage, storedEnabled)
}

// --- Safety Invariants ---

/** Inactive tabs must never display Cost Annotations. */
export const inactiveTabsNeverAnnotate = () =>
  (tabAActive || !tabAAnnotated) && (tabBActive || !tabBAnnotated)

/** First-install rule: once synced with an unset Effective Wage, tabs stay completely asleep. */
export const asleepWhenWageUnset = () =>
  (storedWage === 'unset' && tabARev === storedRev ? !tabAActive && !tabAAnnotated : true) &&
  (storedWage === 'unset' && tabBRev === storedRev ? !tabBActive && !tabBAnnotated : true)

/** Site Overrides and global toggle always match the canonical activation rule once synced. */
export const syncedTabsMatchPolicy = () =>
  (tabARev === storedRev
    ? tabAActive === expectedActive(storedWage, storedEnabled, storedOverrideA, true)
    : true) &&
  (tabBRev === storedRev
    ? tabBActive === expectedActive(storedWage, storedEnabled, storedOverrideB, false)
    : true)

/** Toolbar badge always reflects setup / off / active state once synced. */
export const syncedBadgeMatchesState = () =>
  badgeRev === storedRev ? badge === expectedBadge(storedWage, storedEnabled) : true

/** Revisions never regress ahead of storage, and local mirror & badge never regress. */
export const monotonicRevisions = () =>
  !localRegressed &&
  !badgeRegressed &&
  localMirrorRev <= storedRev &&
  tabARev <= storedRev &&
  tabBRev <= storedRev &&
  badgeRev <= storedRev

// --- Liveness Properties ---

/** @eventuallyAlways */
export const allTabsAndBadgeConverge = () =>
  localMirrorRev === storedRev &&
  tabARev === storedRev &&
  tabBRev === storedRev &&
  badgeRev === storedRev
