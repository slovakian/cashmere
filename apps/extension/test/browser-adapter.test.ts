import { afterEach, describe, expect, test } from 'bun:test'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from '@cashmere/shared'
import {
  areSettingsEqual,
  mirrorLocalSettings,
  mutateSettings,
  queryActiveTabStatus,
  readLocalSettingsFast,
  readSettings,
  resetBrowserAdapterStateForTests,
  subscribeSettings,
  updateToolbarBadge,
  writeSettings,
} from '../src/lib/browser.ts'

const g = globalThis as unknown as { browser?: unknown; chrome?: unknown }
const origBrowser = g.browser
const origChrome = g.chrome

afterEach(() => {
  resetBrowserAdapterStateForTests()
  if (origBrowser === undefined) delete g.browser
  else g.browser = origBrowser
  if (origChrome === undefined) delete g.chrome
  else g.chrome = origChrome
})

describe('cross-browser storage & tabs adapter (Firefox MV2 + Chrome MV3)', () => {
  test('never passes callback arguments to Firefox browser.* Promise-only APIs', async () => {
    delete g.chrome
    const syncStore: Record<string, unknown> = {}
    const localStore: Record<string, unknown> = {}
    const listeners: Array<(changes: Record<string, { newValue?: unknown }>, area: string) => void> = []

    const makeFirefoxArea = (store: Record<string, unknown>, areaName: string) => ({
      async get(...args: unknown[]) {
        // Firefox throws TypeError if a callback 2nd argument is passed to browser.storage.*.get
        if (args.length > 1) {
          throw new TypeError('Incorrect argument types for storageArea.get')
        }
        const key = args[0] as string
        return key in store ? { [key]: store[key] } : {}
      },
      async set(...args: unknown[]) {
        if (args.length > 1) {
          throw new TypeError('Incorrect argument types for storageArea.set')
        }
        const items = args[0] as Record<string, unknown>
        const changes: Record<string, { newValue?: unknown }> = {}
        for (const [k, v] of Object.entries(items)) {
          store[k] = v
          changes[k] = { newValue: v }
        }
        for (const fn of listeners) fn(changes, areaName)
      },
    })

    g.browser = {
      storage: {
        sync: makeFirefoxArea(syncStore, 'sync'),
        local: makeFirefoxArea(localStore, 'local'),
        onChanged: {
          addListener(fn: (c: Record<string, { newValue?: unknown }>, area: string) => void) {
            listeners.push(fn)
          },
          removeListener(fn: (c: Record<string, { newValue?: unknown }>, area: string) => void) {
            const i = listeners.indexOf(fn)
            if (i >= 0) listeners.splice(i, 1)
          },
        },
      },
      tabs: {
        async query(...args: unknown[]) {
          if (args.length > 1) throw new TypeError('Incorrect argument types for tabs.query')
          return [{ id: 7, url: 'https://www.amazon.com/dp/B001' }]
        },
        async sendMessage(...args: unknown[]) {
          if (args.length > 2) throw new TypeError('Incorrect argument types for tabs.sendMessage')
          return { autoDetectedCommerce: true, annotatedCount: 12 }
        },
      },
    }

    const received: number[] = []
    const unsub = subscribeSettings(0, (s) => {
      received.push(s.revision)
    })

    const saved = await writeSettings({
      ...DEFAULT_SETTINGS,
      effectiveWage: 42.5,
      homeCurrency: 'USD',
      revision: 3,
    })

    // Dual local+sync write carrying the exact same revision must fire subscriber ONLY ONCE!
    expect(received).toEqual([3])
    expect(saved.effectiveWage).toBe(42.5)

    const loaded = await readSettings()
    expect(areSettingsEqual(loaded, saved)).toBe(true)

    const fast = await readLocalSettingsFast()
    expect(fast?.effectiveWage).toBe(42.5)

    const status = await queryActiveTabStatus()
    expect(status).toEqual({
      tabId: 7,
      hostname: 'amazon.com',
      autoDetectedCommerce: true,
      annotatedCount: 12,
    })

    unsub()
  })

  test('supports Chrome callback-style storage & prefers higher revision between sync and local', async () => {
    delete g.browser
    const syncStore: Record<string, unknown> = {
      [SETTINGS_STORAGE_KEY]: {
        ...DEFAULT_SETTINGS,
        effectiveWage: 50,
        revision: 5,
      },
    }
    const localStore: Record<string, unknown> = {
      [SETTINGS_STORAGE_KEY]: {
        ...DEFAULT_SETTINGS,
        effectiveWage: 25,
        revision: 2,
      },
    }

    const makeChromeArea = (store: Record<string, unknown>) => ({
      get(key: string, cb: (items: Record<string, unknown>) => void) {
        cb(key in store ? { [key]: store[key] } : {})
      },
      set(items: Record<string, unknown>, cb: () => void) {
        Object.assign(store, items)
        cb()
      },
    })

    g.chrome = {
      storage: {
        sync: makeChromeArea(syncStore),
        local: makeChromeArea(localStore),
      },
      runtime: {},
    }

    const authoritative = await readSettings()
    expect(authoritative.revision).toBe(5)
    expect(authoritative.effectiveWage).toBe(50)

    await mirrorLocalSettings(authoritative)
    const fastAfterMirror = await readLocalSettingsFast()
    expect(fastAfterMirror?.revision).toBe(5)
    expect(fastAfterMirror?.effectiveWage).toBe(50)
  })

  test('serializes concurrent mutateSettings calls without losing updates or colliding revisions, and keeps mirrorLocalSettings & updateToolbarBadge monotonic', async () => {
    delete g.chrome
    const syncStore: Record<string, unknown> = {
      [SETTINGS_STORAGE_KEY]: {
        ...DEFAULT_SETTINGS,
        effectiveWage: 30,
        useWorkdays: false,
        convertForeignCurrencies: true,
        revision: 1,
      },
    }
    const localStore: Record<string, unknown> = { ...syncStore }
    const badgeTexts: string[] = []

    const makeDelayedArea = (store: Record<string, unknown>, delayMs: number) => ({
      async get(key: string) {
        await Bun.sleep(delayMs)
        return key in store ? { [key]: store[key] } : {}
      },
      async set(items: Record<string, unknown>) {
        await Bun.sleep(delayMs)
        Object.assign(store, items)
      },
    })

    g.browser = {
      storage: {
        sync: makeDelayedArea(syncStore, 15),
        local: makeDelayedArea(localStore, 5),
      },
      action: {
        async setBadgeText({ text }: { text: string }) {
          badgeTexts.push(text)
        },
      },
    }

    // Fire two concurrent mutations simultaneously (would previously collide on revision 2 & lose one!)
    const [r1, r2] = await Promise.all([
      mutateSettings((curr) => ({ ...curr, useWorkdays: true })),
      mutateSettings((curr) => ({ ...curr, convertForeignCurrencies: false })),
    ])

    expect(r1.revision).toBe(2)
    expect(r2.revision).toBe(3)
    expect(r2.useWorkdays).toBe(true)
    expect(r2.convertForeignCurrencies).toBe(false)

    // Stale mirrorLocalSettings (revision 1) must NEVER overwrite revision 3 in storage.local
    await mirrorLocalSettings({ ...DEFAULT_SETTINGS, effectiveWage: 10, revision: 1 })
    const localAfterStaleMirror = await readLocalSettingsFast()
    expect(localAfterStaleMirror?.revision).toBe(3)
    expect(localAfterStaleMirror?.useWorkdays).toBe(true)

    // Monotonic badge updates: rev 3 ('OFF') followed by stale rev 1 ('') must NEVER regress to ''
    await updateToolbarBadge({ ...r2, enabled: false, revision: 3 })
    await updateToolbarBadge({ ...DEFAULT_SETTINGS, effectiveWage: 30, enabled: true, revision: 1 })
    expect(badgeTexts).toEqual(['OFF'])
  })

  test('subscribeSettings never invokes callback after unsubscribe', () => {
    delete g.chrome
    const listeners: Array<(changes: Record<string, { newValue?: unknown }>, area: string) => void> =
      []
    g.browser = {
      storage: {
        onChanged: {
          addListener(fn: (c: Record<string, { newValue?: unknown }>, a: string) => void) {
            listeners.push(fn)
          },
          // Simulate broken/no-op removeListener (e.g. invalidated context)
          removeListener() {},
        },
      },
    }

    const seen: number[] = []
    const unsub = subscribeSettings(0, (s) => seen.push(s.revision))
    for (const fn of listeners) {
      fn({ [SETTINGS_STORAGE_KEY]: { newValue: { ...DEFAULT_SETTINGS, revision: 1 } } }, 'sync')
    }
    unsub()
    for (const fn of listeners) {
      fn({ [SETTINGS_STORAGE_KEY]: { newValue: { ...DEFAULT_SETTINGS, revision: 2 } } }, 'sync')
    }
    expect(seen).toEqual([1])
  })
})
