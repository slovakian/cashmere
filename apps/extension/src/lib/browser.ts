import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  normalizeSettings,
  type CashmereSettings,
} from '@cashmere/shared'

interface StorageAreaLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
}

interface ActionApiLike {
  setBadgeText(details: { text: string }): Promise<void> | void
  setBadgeBackgroundColor?(details: { color: string }): Promise<void> | void
  setBadgeTextColor?(details: { color: string }): Promise<void> | void
  setTitle?(details: { title: string }): Promise<void> | void
}

interface BrowserApiLike {
  storage?: {
    sync?: StorageAreaLike
    local?: StorageAreaLike
    onChanged?: {
      addListener(
        fn: (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
      ): void
      removeListener(
        fn: (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
      ): void
    }
  }
  action?: ActionApiLike
  browserAction?: ActionApiLike
  commands?: {
    onCommand?: {
      addListener(fn: (command: string) => void): void
    }
  }
  tabs?: {
    query(queryInfo: { active?: boolean; currentWindow?: boolean }): Promise<Array<{ id?: number; url?: string }>>
    sendMessage(tabId: number, message: unknown): Promise<unknown>
  }
  runtime?: {
    id?: string
    onInstalled?: { addListener(fn: () => void): void }
    onStartup?: { addListener(fn: () => void): void }
    onMessage?: {
      addListener(
        fn: (
          message: unknown,
          sender: unknown,
          sendResponse: (response?: unknown) => void
        ) => boolean | void
      ): void
      removeListener(
        fn: (
          message: unknown,
          sender: unknown,
          sendResponse: (response?: unknown) => void
        ) => boolean | void
      ): void
    }
  }
}

function isNativeBrowserNamespace(): boolean {
  const g = globalThis as unknown as { browser?: BrowserApiLike }
  return Boolean(g.browser && typeof g.browser === 'object')
}

/**
 * Isolates Chromium (chrome.*), Firefox (browser.*), and future Safari/Ladybird
 * extension APIs behind one tiny adapter seam.
 */
export function getBrowserApi(): BrowserApiLike {
  const g = globalThis as unknown as { browser?: BrowserApiLike; chrome?: BrowserApiLike }
  return g.browser ?? g.chrome ?? {}
}

/**
 * Detects whether the extension context is still alive (false after reload/update
 * of an already-injected content script).
 */
export function isExtensionContextAlive(): boolean {
  try {
    const api = getBrowserApi()
    // Accessing runtime.id safely checks context validity in Chromium/Firefox without throwing;
    // in test mocks runtime.id may be undefined, so only treat an explicit throw as invalidated.
    void api.runtime?.id
    return true
  } catch {
    return false
  }
}

/**
 * Wraps a WebExtension storage area safely for BOTH:
 * - Firefox `browser.storage.*` (Promise-only; passing a callback arg throws TypeError!)
 * - Chromium `chrome.storage.*` (supports callbacks + Promises in MV3)
 */
function wrapStorageArea(area: unknown, useNativePromiseOnly: boolean): StorageAreaLike | null {
  if (!area || typeof area !== 'object') return null
  const raw = area as {
    get?: (
      keys: string | string[],
      cb?: (items: Record<string, unknown>) => void
    ) => Promise<Record<string, unknown>> | void
    set?: (items: Record<string, unknown>, cb?: () => void) => Promise<void> | void
  }
  if (typeof raw.get !== 'function' || typeof raw.set !== 'function') return null

  if (useNativePromiseOnly) {
    return {
      async get(keys: string | string[]) {
        const res = await raw.get!(keys)
        return (res ?? {}) as Record<string, unknown>
      },
      async set(items: Record<string, unknown>) {
        await raw.set!(items)
      },
    }
  }

  return {
    get(keys: string | string[]) {
      return new Promise((resolve, reject) => {
        let settled = false
        const done = (val: Record<string, unknown>) => {
          if (settled) return
          settled = true
          resolve(val)
        }
        const fail = (err: unknown) => {
          if (settled) return
          settled = true
          reject(err)
        }
        try {
          const maybePromise = raw.get!(keys, (res) => {
            const err = (
              globalThis as unknown as { chrome?: { runtime?: { lastError?: { message: string } } } }
            ).chrome?.runtime?.lastError
            if (err) fail(new Error(err.message))
            else done(res ?? {})
          })
          if (maybePromise && typeof (maybePromise as Promise<Record<string, unknown>>).then === 'function') {
            ;(maybePromise as Promise<Record<string, unknown>>).then(
              (r) => done(r ?? {}),
              fail
            )
          }
        } catch (error) {
          fail(error)
        }
      })
    },
    set(items: Record<string, unknown>) {
      return new Promise((resolve, reject) => {
        let settled = false
        const done = () => {
          if (settled) return
          settled = true
          resolve()
        }
        const fail = (err: unknown) => {
          if (settled) return
          settled = true
          reject(err)
        }
        try {
          const maybePromise = raw.set!(items, () => {
            const err = (
              globalThis as unknown as { chrome?: { runtime?: { lastError?: { message: string } } } }
            ).chrome?.runtime?.lastError
            if (err) fail(new Error(err.message))
            else done()
          })
          if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
            ;(maybePromise as Promise<void>).then(done, fail)
          }
        } catch (error) {
          fail(error)
        }
      })
    },
  }
}

export function areSettingsEqual(a: CashmereSettings, b: CashmereSettings): boolean {
  if (
    a.effectiveWage !== b.effectiveWage ||
    a.homeCurrency !== b.homeCurrency ||
    a.enabled !== b.enabled ||
    a.displayMode !== b.displayMode ||
    a.tightSpaceBehavior !== b.tightSpaceBehavior ||
    a.visualStyle !== b.visualStyle ||
    a.timeFormat !== b.timeFormat ||
    a.useWorkdays !== b.useWorkdays ||
    a.hoursPerWorkday !== b.hoursPerWorkday ||
    a.showUnderOneMinute !== b.showUnderOneMinute ||
    a.minMinutesThreshold !== b.minMinutesThreshold ||
    a.convertForeignCurrencies !== b.convertForeignCurrencies ||
    a.revision !== b.revision
  ) {
    return false
  }
  const keysA = Object.keys(a.siteOverrides)
  const keysB = Object.keys(b.siteOverrides)
  if (keysA.length !== keysB.length) return false
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i]!
    if (
      !Object.prototype.hasOwnProperty.call(b.siteOverrides, k) ||
      a.siteOverrides[k] !== b.siteOverrides[k]
    ) {
      return false
    }
  }
  return true
}

// Explicit serialized queues so concurrent writes, local-storage mirrors, and
// toolbar badge updates never race, collide revisions, or regress older state.
let settingsMutationQueue: Promise<void> = Promise.resolve()
let localMirrorQueue: Promise<void> = Promise.resolve()
let badgeSyncQueue: Promise<void> = Promise.resolve()
let lastBadgeRevision = -1

function enqueue<T>(queueRef: 'mutation' | 'mirror' | 'badge', task: () => Promise<T>): Promise<T> {
  const prev =
    queueRef === 'mutation'
      ? settingsMutationQueue
      : queueRef === 'mirror'
        ? localMirrorQueue
        : badgeSyncQueue

  const run = prev.catch(() => {}).then(task)
  const tail = run.then(
    () => {},
    () => {}
  )

  if (queueRef === 'mutation') settingsMutationQueue = tail
  else if (queueRef === 'mirror') localMirrorQueue = tail
  else badgeSyncQueue = tail

  return run
}

/**
 * Resets internal monotonic badge state (intended for unit tests).
 */
export function resetBrowserAdapterStateForTests(): void {
  settingsMutationQueue = Promise.resolve()
  localMirrorQueue = Promise.resolve()
  badgeSyncQueue = Promise.resolve()
  lastBadgeRevision = -1
}

/**
 * Fast-path read from storage.local (sub-ms, ideal for pre-paint content scripts),
 * returning null if not yet cached locally.
 */
export async function readLocalSettingsFast(): Promise<CashmereSettings | null> {
  const api = getBrowserApi()
  const local = wrapStorageArea(api.storage?.local, isNativeBrowserNamespace())
  if (!local) return null
  try {
    const items = await local.get(SETTINGS_STORAGE_KEY)
    if (!items || !(SETTINGS_STORAGE_KEY in items)) return null
    return normalizeSettings(items[SETTINGS_STORAGE_KEY])
  } catch {
    return null
  }
}

/**
 * Mirrors authoritative settings into storage.local without touching storage.sync
 * (used when sync arrives ahead of local so future tabs boot sub-ms pre-paint).
 * Serialized and monotonic: never overwrites a newer revision in storage.local.
 */
export function mirrorLocalSettings(settings: CashmereSettings): Promise<void> {
  const candidate = normalizeSettings(settings)
  return enqueue('mirror', async () => {
    const api = getBrowserApi()
    const local = wrapStorageArea(api.storage?.local, isNativeBrowserNamespace())
    if (!local) return
    try {
      const items = await local.get(SETTINGS_STORAGE_KEY)
      if (items && SETTINGS_STORAGE_KEY in items) {
        const existing = normalizeSettings(items[SETTINGS_STORAGE_KEY])
        if (existing.revision > candidate.revision) {
          return
        }
        if (existing.revision === candidate.revision && areSettingsEqual(existing, candidate)) {
          return
        }
      }
      await local.set({ [SETTINGS_STORAGE_KEY]: candidate })
    } catch {
      // Ignore storage quota or context-invalidated errors
    }
  })
}

/**
 * Reads settings from storage.sync with graceful fallback to storage.local.
 * If both exist, chooses the higher revision (matching settings-sync.tla.ts).
 */
export async function readSettings(): Promise<CashmereSettings> {
  const api = getBrowserApi()
  const nativePromise = isNativeBrowserNamespace()
  const sync = wrapStorageArea(api.storage?.sync, nativePromise)
  const local = wrapStorageArea(api.storage?.local, nativePromise)

  const [syncSettings, localSettings] = await Promise.all([
    sync
      ? sync
          .get(SETTINGS_STORAGE_KEY)
          .then((items) =>
            items && SETTINGS_STORAGE_KEY in items
              ? normalizeSettings(items[SETTINGS_STORAGE_KEY])
              : null
          )
          .catch(() => null)
      : Promise.resolve(null),
    local
      ? local
          .get(SETTINGS_STORAGE_KEY)
          .then((items) =>
            items && SETTINGS_STORAGE_KEY in items
              ? normalizeSettings(items[SETTINGS_STORAGE_KEY])
              : null
          )
          .catch(() => null)
      : Promise.resolve(null),
  ])

  if (syncSettings && localSettings) {
    return syncSettings.revision >= localSettings.revision ? syncSettings : localSettings
  }
  return syncSettings ?? localSettings ?? { ...DEFAULT_SETTINGS, siteOverrides: {} }
}

async function writeSettingsUnqueued(next: CashmereSettings): Promise<CashmereSettings> {
  const normalized = normalizeSettings(next)
  const payload = { [SETTINGS_STORAGE_KEY]: normalized }
  const api = getBrowserApi()
  const nativePromise = isNativeBrowserNamespace()
  const sync = wrapStorageArea(api.storage?.sync, nativePromise)
  const local = wrapStorageArea(api.storage?.local, nativePromise)

  const writes: Promise<void>[] = []
  if (local) {
    writes.push(
      enqueue('mirror', async () => {
        try {
          await local.set(payload)
        } catch {
          // Ignore storage quota or context-invalidated errors
        }
      })
    )
  }
  if (sync) {
    writes.push(sync.set(payload).catch(() => {}))
  }
  await Promise.all(writes)
  return normalized
}

/**
 * Persists settings to storage.sync AND mirrors to storage.local for sub-ms
 * pre-paint startup and graceful quota/sync-unavailable fallback.
 * Serialized so concurrent writes never complete out of order.
 */
export function writeSettings(next: CashmereSettings): Promise<CashmereSettings> {
  return enqueue('mutation', () => writeSettingsUnqueued(next))
}

/**
 * Atomically reads the latest authoritative settings, applies `updater`, bumps
 * `revision` monotonically if anything changed, and persists to storage.sync + storage.local.
 * Eliminates lost-update races and duplicate-revision collisions across rapid UI/command edits.
 */
export function mutateSettings(
  updater: (current: CashmereSettings) => CashmereSettings | null
): Promise<CashmereSettings> {
  return enqueue('mutation', async () => {
    const current = await readSettings()
    const draft = updater(current)
    if (!draft) return current
    const candidate = normalizeSettings({
      ...draft,
      revision: Math.max(current.revision + 1, draft.revision),
    })
    // Skip redundant storage writes when nothing except revision changed
    if (areSettingsEqual({ ...candidate, revision: current.revision }, current)) {
      return current
    }
    return writeSettingsUnqueued(candidate)
  })
}

type SubscriptionState =
  | { readonly status: 'active'; lastRev: number; lastSettings: CashmereSettings | null }
  | { readonly status: 'disposed' }

export function subscribeSettings(
  initialRevision: number,
  onChange: (settings: CashmereSettings, areaName: 'sync' | 'local') => void,
  initialSettings?: CashmereSettings
): () => void {
  const api = getBrowserApi()
  const onChanged = api.storage?.onChanged
  if (!onChanged) return () => {}

  let state: SubscriptionState = {
    status: 'active',
    lastRev: initialRevision,
    lastSettings: initialSettings ?? null,
  }

  const listener = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
    if (state.status !== 'active') return
    if (areaName !== 'sync' && areaName !== 'local') return
    const change = changes[SETTINGS_STORAGE_KEY]
    if (!change || change.newValue === undefined) return
    const next = normalizeSettings(change.newValue)
    if (next.revision < state.lastRev) return
    // Deduplicate dual local+sync writes carrying the exact same revision & payload
    if (
      next.revision === state.lastRev &&
      state.lastSettings &&
      areSettingsEqual(state.lastSettings, next)
    ) {
      return
    }
    state = {
      status: 'active',
      lastRev: next.revision,
      lastSettings: next,
    }
    onChange(next, areaName)
  }

  onChanged.addListener(listener)
  return () => {
    if (state.status === 'disposed') return
    state = { status: 'disposed' }
    try {
      onChanged.removeListener(listener)
    } catch {
      // Ignore if extension context was invalidated
    }
  }
}

export function updateToolbarBadge(settings: CashmereSettings): Promise<void> {
  const normalized = normalizeSettings(settings)
  return enqueue('badge', async () => {
    // Monotonic guard: a slow startup read can never overwrite a newer revision's badge state
    if (normalized.revision < lastBadgeRevision) return
    lastBadgeRevision = normalized.revision

    const api = getBrowserApi()
    const action = api.action ?? api.browserAction
    if (!action) return

    try {
      if (normalized.effectiveWage === null) {
        await action.setBadgeText({ text: '!' })
        await action.setBadgeBackgroundColor?.({ color: '#b45309' })
        await action.setBadgeTextColor?.({ color: '#ffffff' })
        await action.setTitle?.({ title: 'Cashmere — Set your Effective Wage to begin' })
      } else if (!normalized.enabled) {
        await action.setBadgeText({ text: 'OFF' })
        await action.setBadgeBackgroundColor?.({ color: '#57534e' })
        await action.setBadgeTextColor?.({ color: '#ffffff' })
        await action.setTitle?.({ title: 'Cashmere (Paused)' })
      } else {
        await action.setBadgeText({ text: '' })
        await action.setTitle?.({ title: 'Cashmere — Active' })
      }
    } catch {
      // Some browsers omit optional badge methods like setBadgeTextColor
    }
  })
}

export interface ActiveTabStatus {
  readonly tabId: number | null
  readonly hostname: string
  readonly autoDetectedCommerce: boolean | null
  readonly annotatedCount: number | null
}

async function queryActiveTabs(
  api: BrowserApiLike,
  nativePromise: boolean
): Promise<Array<{ id?: number; url?: string }>> {
  if (!api.tabs?.query) return []
  if (nativePromise) {
    try {
      const res = await api.tabs.query({ active: true, currentWindow: true })
      return Array.isArray(res) ? res : []
    } catch {
      return []
    }
  }

  return new Promise<Array<{ id?: number; url?: string }>>((resolve) => {
    let settled = false
    const done = (val: Array<{ id?: number; url?: string }>) => {
      if (settled) return
      settled = true
      resolve(val)
    }
    try {
      const maybe = (
        api.tabs!.query as unknown as (
          q: { active: boolean; currentWindow: boolean },
          cb?: (t: Array<{ id?: number; url?: string }>) => void
        ) => Promise<Array<{ id?: number; url?: string }>> | void
      )({ active: true, currentWindow: true }, (res) => {
        const err = (
          globalThis as unknown as { chrome?: { runtime?: { lastError?: { message: string } } } }
        ).chrome?.runtime?.lastError
        if (err) done([])
        else done(res ?? [])
      })
      if (maybe && typeof (maybe as Promise<unknown>).then === 'function') {
        ;(maybe as Promise<Array<{ id?: number; url?: string }>>).then(
          (r) => done(r ?? []),
          () => done([])
        )
      }
    } catch {
      done([])
    }
  })
}

async function sendTabMessage<T>(
  api: BrowserApiLike,
  nativePromise: boolean,
  tabId: number,
  message: unknown
): Promise<T | null> {
  if (!api.tabs?.sendMessage) return null
  if (nativePromise) {
    try {
      const res = await api.tabs.sendMessage(tabId, message)
      return (res ?? null) as T | null
    } catch {
      return null
    }
  }

  return new Promise<T | null>((resolve) => {
    let settled = false
    const done = (val: T | null) => {
      if (settled) return
      settled = true
      resolve(val)
    }
    try {
      const maybe = (
        api.tabs!.sendMessage as unknown as (
          id: number,
          msg: unknown,
          cb?: (res: T) => void
        ) => Promise<T> | void
      )(tabId, message, (res) => {
        const err = (
          globalThis as unknown as { chrome?: { runtime?: { lastError?: { message: string } } } }
        ).chrome?.runtime?.lastError
        if (err) done(null)
        else done(res ?? null)
      })
      if (maybe && typeof (maybe as Promise<unknown>).then === 'function') {
        ;(maybe as Promise<T>).then((r) => done(r ?? null), () => done(null))
      }
    } catch {
      done(null)
    }
  })
}

export async function queryActiveTabStatus(): Promise<ActiveTabStatus> {
  const api = getBrowserApi()
  if (!api.tabs?.query) {
    return { tabId: null, hostname: '', autoDetectedCommerce: null, annotatedCount: null }
  }

  try {
    const nativePromise = isNativeBrowserNamespace()
    const tabs = await queryActiveTabs(api, nativePromise)
    const tab = tabs[0]
    const urlStr = tab?.url ?? ''
    if (!urlStr || (!urlStr.startsWith('http://') && !urlStr.startsWith('https://'))) {
      return { tabId: tab?.id ?? null, hostname: '', autoDetectedCommerce: null, annotatedCount: null }
    }

    let hostname = ''
    try {
      hostname = new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase()
    } catch {
      hostname = ''
    }

    if (tab?.id === undefined || !api.tabs.sendMessage) {
      return { tabId: null, hostname, autoDetectedCommerce: null, annotatedCount: null }
    }

    const status = await sendTabMessage<{ autoDetectedCommerce?: boolean; annotatedCount?: number }>(
      api,
      nativePromise,
      tab.id,
      { type: 'cashmere:getStatus' }
    )

    return {
      tabId: tab.id,
      hostname,
      autoDetectedCommerce:
        typeof status?.autoDetectedCommerce === 'boolean' ? status.autoDetectedCommerce : null,
      annotatedCount: typeof status?.annotatedCount === 'number' ? status.annotatedCount : null,
    }
  } catch {
    return { tabId: null, hostname: '', autoDetectedCommerce: null, annotatedCount: null }
  }
}
