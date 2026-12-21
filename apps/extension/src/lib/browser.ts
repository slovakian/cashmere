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

/**
 * Isolates Chromium (chrome.*), Firefox (browser.*), and future Safari/Ladybird
 * extension APIs behind one tiny adapter seam.
 */
export function getBrowserApi(): BrowserApiLike {
  const g = globalThis as unknown as { browser?: BrowserApiLike; chrome?: BrowserApiLike }
  return g.browser ?? g.chrome ?? {}
}

function wrapStorageArea(area: unknown): StorageAreaLike | null {
  if (!area || typeof area !== 'object') return null
  const raw = area as {
    get?: (keys: string, cb?: (items: Record<string, unknown>) => void) => Promise<Record<string, unknown>> | void
    set?: (items: Record<string, unknown>, cb?: () => void) => Promise<void> | void
  }
  if (typeof raw.get !== 'function' || typeof raw.set !== 'function') return null

  return {
    get(keys: string | string[]) {
      return new Promise((resolve, reject) => {
        try {
          const maybePromise = raw.get!(keys as string, (res) => {
            const err = (globalThis as unknown as { chrome?: { runtime?: { lastError?: { message: string } } } })
              .chrome?.runtime?.lastError
            if (err) reject(new Error(err.message))
            else resolve(res ?? {})
          })
          if (maybePromise && typeof (maybePromise as Promise<Record<string, unknown>>).then === 'function') {
            ;(maybePromise as Promise<Record<string, unknown>>).then(resolve, reject)
          }
        } catch (error) {
          reject(error)
        }
      })
    },
    set(items: Record<string, unknown>) {
      return new Promise((resolve, reject) => {
        try {
          const maybePromise = raw.set!(items, () => {
            const err = (globalThis as unknown as { chrome?: { runtime?: { lastError?: { message: string } } } })
              .chrome?.runtime?.lastError
            if (err) reject(new Error(err.message))
            else resolve()
          })
          if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
            ;(maybePromise as Promise<void>).then(resolve, reject)
          }
        } catch (error) {
          reject(error)
        }
      })
    },
  }
}

/**
 * Fast-path read from storage.local (sub-ms, ideal for pre-paint content scripts),
 * returning null if not yet cached locally.
 */
export async function readLocalSettingsFast(): Promise<CashmereSettings | null> {
  const api = getBrowserApi()
  const local = wrapStorageArea(api.storage?.local)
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
 * Reads settings from storage.sync with graceful fallback to storage.local.
 * If both exist, chooses the higher revision (matching settings-sync.tla.ts).
 */
export async function readSettings(): Promise<CashmereSettings> {
  const api = getBrowserApi()
  const sync = wrapStorageArea(api.storage?.sync)
  const local = wrapStorageArea(api.storage?.local)

  let syncSettings: CashmereSettings | null = null
  let localSettings: CashmereSettings | null = null

  if (sync) {
    try {
      const items = await sync.get(SETTINGS_STORAGE_KEY)
      if (items && SETTINGS_STORAGE_KEY in items) {
        syncSettings = normalizeSettings(items[SETTINGS_STORAGE_KEY])
      }
    } catch {
      // Fall back to storage.local
    }
  }

  if (local) {
    try {
      const items = await local.get(SETTINGS_STORAGE_KEY)
      if (items && SETTINGS_STORAGE_KEY in items) {
        localSettings = normalizeSettings(items[SETTINGS_STORAGE_KEY])
      }
    } catch {
      // Ignore
    }
  }

  if (syncSettings && localSettings) {
    return syncSettings.revision >= localSettings.revision ? syncSettings : localSettings
  }
  return syncSettings ?? localSettings ?? { ...DEFAULT_SETTINGS, siteOverrides: {} }
}

/**
 * Persists settings to storage.sync AND mirrors to storage.local for sub-ms
 * pre-paint startup and graceful quota/sync-unavailable fallback.
 */
export async function writeSettings(next: CashmereSettings): Promise<CashmereSettings> {
  const normalized = normalizeSettings(next)
  const payload = { [SETTINGS_STORAGE_KEY]: normalized }
  const api = getBrowserApi()
  const sync = wrapStorageArea(api.storage?.sync)
  const local = wrapStorageArea(api.storage?.local)

  const writes: Promise<void>[] = []
  if (local) {
    writes.push(local.set(payload).catch(() => {}))
  }
  if (sync) {
    writes.push(sync.set(payload).catch(() => {}))
  }
  await Promise.all(writes)
  return normalized
}

export function subscribeSettings(
  initialRevision: number,
  onChange: (settings: CashmereSettings) => void
): () => void {
  const api = getBrowserApi()
  const onChanged = api.storage?.onChanged
  if (!onChanged) return () => {}

  let lastRev = initialRevision

  const listener = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
    if (areaName !== 'sync' && areaName !== 'local') return
    const change = changes[SETTINGS_STORAGE_KEY]
    if (!change || change.newValue === undefined) return
    const next = normalizeSettings(change.newValue)
    if (next.revision < lastRev) return
    lastRev = next.revision
    onChange(next)
  }

  onChanged.addListener(listener)
  return () => {
    onChanged.removeListener(listener)
  }
}

export async function updateToolbarBadge(settings: CashmereSettings): Promise<void> {
  const api = getBrowserApi()
  const action = api.action ?? api.browserAction
  if (!action) return

  try {
    if (settings.effectiveWage === null) {
      await action.setBadgeText({ text: '!' })
      await action.setBadgeBackgroundColor?.({ color: '#b45309' })
      await action.setBadgeTextColor?.({ color: '#ffffff' })
      await action.setTitle?.({ title: 'Cashmere — Set your Effective Wage to begin' })
    } else if (!settings.enabled) {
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
}

export interface ActiveTabStatus {
  readonly tabId: number | null
  readonly hostname: string
  readonly autoDetectedCommerce: boolean | null
  readonly annotatedCount: number | null
}

export async function queryActiveTabStatus(): Promise<ActiveTabStatus> {
  const api = getBrowserApi()
  if (!api.tabs?.query) {
    return { tabId: null, hostname: '', autoDetectedCommerce: null, annotatedCount: null }
  }

  try {
    const tabs = await new Promise<Array<{ id?: number; url?: string }>>((resolve) => {
      const maybe = (api.tabs!.query as unknown as (
        q: { active: boolean; currentWindow: boolean },
        cb?: (t: Array<{ id?: number; url?: string }>) => void
      ) => Promise<Array<{ id?: number; url?: string }>> | void)(
        { active: true, currentWindow: true },
        (res) => resolve(res ?? [])
      )
      if (maybe && typeof (maybe as Promise<unknown>).then === 'function') {
        ;(maybe as Promise<Array<{ id?: number; url?: string }>>).then(resolve, () => resolve([]))
      }
    })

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

    const status = await new Promise<{ autoDetectedCommerce?: boolean; annotatedCount?: number } | null>(
      (resolve) => {
        try {
          const maybe = (api.tabs!.sendMessage as unknown as (
            id: number,
            msg: unknown,
            cb?: (res: { autoDetectedCommerce?: boolean; annotatedCount?: number }) => void
          ) => Promise<{ autoDetectedCommerce?: boolean; annotatedCount?: number }> | void)(
            tab.id!,
            { type: 'cashmere:getStatus' },
            (res) => resolve(res ?? null)
          )
          if (maybe && typeof (maybe as Promise<unknown>).then === 'function') {
            ;(maybe as Promise<{ autoDetectedCommerce?: boolean; annotatedCount?: number }>).then(
              (r) => resolve(r ?? null),
              () => resolve(null)
            )
          }
        } catch {
          resolve(null)
        }
      }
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
