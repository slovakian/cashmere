import {
  getBrowserApi,
  mirrorLocalSettings,
  mutateSettings,
  readSettings,
  subscribeSettings,
  updateToolbarBadge,
} from './lib/browser'

const api = getBrowserApi()

async function syncBadgeFromStorage(): Promise<void> {
  const settings = await readSettings()
  await updateToolbarBadge(settings)
  // Serialized + monotonic: only updates storage.local when `settings.revision` is newer
  await mirrorLocalSettings(settings)
}

// Register ALL MV3 service worker event listeners synchronously at top level
// so Chromium delivers wake events reliably after idle suspension.
api.runtime?.onInstalled?.addListener(() => {
  void syncBadgeFromStorage()
})

api.runtime?.onStartup?.addListener(() => {
  void syncBadgeFromStorage()
})

// Serialized atomic toggle-cashmere keypresses via mutateSettings so rapid
// presses never race, collide revisions, or regress toolbar badge state.
api.commands?.onCommand?.addListener((command) => {
  if (command !== 'toggle-cashmere') return
  void mutateSettings((current) => {
    if (current.effectiveWage === null) return null
    return {
      ...current,
      enabled: !current.enabled,
    }
  })
    .then((next) => updateToolbarBadge(next))
    .catch(() => {})
})

// Top-level synchronous storage listener: keeps toolbar badge synced monotonically
// and mirrors cross-device storage.sync updates into storage.local without ever
// regressing a newer local revision.
subscribeSettings(0, (updated, areaName) => {
  void updateToolbarBadge(updated)
  if (areaName === 'sync') {
    void mirrorLocalSettings(updated)
  }
})

// Initial badge sync on worker boot
void syncBadgeFromStorage()
