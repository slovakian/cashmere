import {
  getBrowserApi,
  readSettings,
  subscribeSettings,
  updateToolbarBadge,
  writeSettings,
} from './lib/browser'

const api = getBrowserApi()

async function syncBadgeFromStorage(): Promise<void> {
  const settings = await readSettings()
  await updateToolbarBadge(settings)
}

api.runtime?.onInstalled?.addListener(() => {
  void syncBadgeFromStorage()
})

api.runtime?.onStartup?.addListener(() => {
  void syncBadgeFromStorage()
})

// Keyboard shortcut (commands.toggle-cashmere) toggles Cashmere globally across all tabs
// via storage.sync/local (zero tabs permission needed).
api.commands?.onCommand?.addListener((command) => {
  if (command !== 'toggle-cashmere') return
  void (async () => {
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
  })()
})

// Keep toolbar badge in sync with storage changes from popup or synced browsers
void (async () => {
  const initial = await readSettings()
  await updateToolbarBadge(initial)
  subscribeSettings(initial.revision, (updated) => {
    void updateToolbarBadge(updated)
  })
})()
