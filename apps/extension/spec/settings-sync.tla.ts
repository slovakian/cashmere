/**
 * Formal TLA-ts specification of Cashmere's settings, Effective Wage onboarding,
 * global toggle / keyboard command, Site Override, storage.sync -> storage.local
 * fallback, and multi-tab convergence.
 *
 * Bounds:
 * - 2 tabs: tabA (commerce page, autoDetected = true), tabB (non-commerce page, autoDetected = false)
 * - Revisions bounded to 0..3 so state space stays finite while exploring all orderings
 * - Storage backend can degrade from 'sync' to 'local' at any point
 *
 * Assumptions:
 * - Browser delivers storage.onChanged notifications fairly to open tabs and background worker
 * - Each write atomically bumps revision in the active storage area
 */

type WageState = 'unset' | 'set'
type SiteOverride = 'auto' | 'force_on' | 'force_off'
type BadgeState = 'setup' | 'off' | 'active'
type StorageBackend = 'sync' | 'local'

const MAX_REV = 3

// Authoritative persisted state (storage.sync with automatic fallback to storage.local)
let backend: StorageBackend = 'sync'
let storedWage: WageState = 'unset'
let storedEnabled = true
let storedOverrideA: SiteOverride = 'auto'
let storedOverrideB: SiteOverride = 'auto'
let storedRev = 0

// Tab A: commerce page (autoDetected = true)
let tabARev = 0
let tabAActive = false
let tabAAnnotated = false

// Tab B: non-commerce page (autoDetected = false)
let tabBRev = 0
let tabBActive = false
let tabBAnnotated = false

// Background toolbar badge state
let badgeRev = 0
let badge: BadgeState = 'setup'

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
}

export function clearEffectiveWage() {
  if (storedRev >= MAX_REV) return
  if (storedWage === 'unset') return
  storedWage = 'unset'
  storedRev = storedRev + 1
}

export function toggleGlobalEnabled() {
  if (storedRev >= MAX_REV) return
  storedEnabled = !storedEnabled
  storedRev = storedRev + 1
}

export function setOverrideTabA(override: SiteOverride) {
  if (storedRev >= MAX_REV) return
  if (storedOverrideA === override) return
  storedOverrideA = override
  storedRev = storedRev + 1
}

export function setOverrideTabB(override: SiteOverride) {
  if (storedRev >= MAX_REV) return
  if (storedOverrideB === override) return
  storedOverrideB = override
  storedRev = storedRev + 1
}

export function fallbackSyncToLocal() {
  if (backend === 'local') return
  // On storage.sync quota/availability error, mirror current settings to storage.local
  // without losing stored revision or user preferences.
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

/** Revisions never regress ahead of storage. */
export const monotonicRevisions = () =>
  tabARev <= storedRev && tabBRev <= storedRev && badgeRev <= storedRev

// --- Liveness Properties ---

/** @eventuallyAlways */
export const allTabsAndBadgeConverge = () =>
  tabARev === storedRev && tabBRev === storedRev && badgeRev === storedRev
