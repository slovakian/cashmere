import {
  getBrowserApi,
  mirrorLocalSettings,
  readLocalSettingsFast,
  readSettings,
  subscribeSettings,
  updateToolbarBadge,
  writeSettings,
} from './lib/browser'

const api = getBrowserApi()

async function syncBadgeFromStorage(): Promise<void> {
  const settings = await readSettings()
  await updateToolbarBadge(settings)
  // Keep storage.local warm when storage.sync arrived ahead from another device
  const local = await readLocalSettingsFast()
  if (!local || settings.revision > local.revision) {
    await mirrorLocalSettings(settings)
  }
}

// Register ALL MV3 service worker event listeners synchronously at top level
// so Chromium delivers wake events reliably after idle suspension.
api.runtime?.onInstalled?.addListener(() => {
  void syncBadgeFromStorage()
})

api.runtime?.onStartup?.addListener(() => {
  void syncBadgeFromStorage()
})

// Serialize rapid toggle-cashmere keypresses so revisions never race or drop toggles.
let commandQueue: Promise<void> = Promise.resolve()

api.commands?.onCommand?.addListener((command) => {
  if (command !== 'toggle-cashmere') return
  commandQueue = commandQueue
    .then(async () => {
      const current = await readSettings()
      if (current.effectiveWage === null) {
        await updateToolbarBadge(current)
        return
      }
      const next = await writeSettings({
        ...current,
        enabled: !current.enabled,
        revision: current.revision + 1,
      })
      await updateToolbarBadge(next)
    })
    .catch(() => {})
})

// Top-level synchronous storage listener: keeps toolbar badge synced and mirrors
// cross-device storage.sync updates into storage.local for sub-ms pre-paint startup.
subscribeSettings(0, (updated, areaName) => {
  void updateToolbarBadge(updated)
  if (areaName === 'sync') {
    void (async () => {
      const local = await readLocalSettingsFast()
      if (!local || updated.revision > local.revision) {
        await mirrorLocalSettings(updated)
      }
    })()
  }
})

// Initial badge sync on worker boot
void syncBadgeFromStorage()
