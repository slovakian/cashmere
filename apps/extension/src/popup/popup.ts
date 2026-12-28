import {
  CURRENCY_TABLE,
  DEFAULT_SETTINGS,
  SUPPORTED_CURRENCIES,
  WAGE_PROMPT,
  calculateTimeCost,
  formatCostAnnotation,
  getSiteOverride,
  withSiteOverride,
  type CashmereSettings,
  type CurrencyCode,
  type DisplayMode,
  type SiteOverrideValue,
  type TightSpaceBehavior,
  type TimeFormat,
  type VisualStyle,
} from '@cashmere/shared'
import {
  queryActiveTabStatus,
  readSettings,
  subscribeSettings,
  updateToolbarBadge,
  writeSettings,
  type ActiveTabStatus,
} from '../lib/browser'

const POPULAR_CURRENCIES: readonly CurrencyCode[] = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'JPY',
  'CHF',
  'INR',
  'KRW',
  'BRL',
  'MXN',
  'SEK',
]

const SORTED_CURRENCIES = [
  ...POPULAR_CURRENCIES.map((code) => CURRENCY_TABLE[code]),
  ...SUPPORTED_CURRENCIES.filter((c) => !POPULAR_CURRENCIES.includes(c.code)).sort((a, b) =>
    a.code.localeCompare(b.code)
  ),
]

const app = document.getElementById('app') as HTMLElement

let settings: CashmereSettings = { ...DEFAULT_SETTINGS, siteOverrides: {} }
let tabStatus: ActiveTabStatus = {
  tabId: null,
  hostname: '',
  autoDetectedCommerce: null,
  annotatedCount: null,
}
let activeTab: 'overview' | 'settings' = 'overview'
let copiedPrompt = false
let copiedTimer: ReturnType<typeof setTimeout> | null = null
let wageSaveTimer: ReturnType<typeof setTimeout> | null = null
let showPromptPreview = false
let wageDraft = ''
let currencyDraft: CurrencyCode = 'USD'

const IS_MAC = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)
const SHORTCUT_LABEL = IS_MAC ? '⌥⇧C' : 'Alt+Shift+C'

/**
 * Picks a realistic ~30 USD-equivalent sample Purchase Price for any of the 40 supported
 * currencies so the live preview always makes intuitive sense.
 */
function getSamplePriceForCurrency(code: CurrencyCode): { amount: number; display: string } {
  const info = CURRENCY_TABLE[code]
  if (info.perUsd <= 2) {
    return { amount: 29.99, display: `${info.symbol}29.99` }
  }
  const raw = 30 * info.perUsd
  let rounded: number
  if (raw >= 100000) {
    rounded = Math.round(raw / 50000) * 50000
  } else if (raw >= 10000) {
    rounded = Math.round(raw / 5000) * 5000
  } else if (raw >= 1000) {
    rounded = Math.round(raw / 500) * 500
  } else if (raw >= 100) {
    rounded = Math.round(raw / 50) * 50
  } else {
    rounded = Math.round(raw / 10) * 10
  }
  const amount = Math.max(10, rounded)
  return { amount, display: `${info.symbol}${amount.toLocaleString('en-US')}` }
}

function isEditingNumericInput(): boolean {
  const active = document.activeElement
  if (!(active instanceof HTMLInputElement)) return false
  return (
    active.id === 'wage-input' ||
    active.id === 'quick-wage' ||
    active.id === 'hours-per-workday' ||
    active.id === 'min-threshold'
  )
}

async function persist(patch: Partial<CashmereSettings>, options: { rerender?: boolean } = {}): Promise<void> {
  const next = await writeSettings({
    ...settings,
    ...patch,
    revision: settings.revision + 1,
  })
  settings = next
  await updateToolbarBadge(next)
  if (options.rerender !== false) {
    render()
  }
}

async function persistFull(nextSettings: CashmereSettings): Promise<void> {
  const saved = await writeSettings(nextSettings)
  settings = saved
  await updateToolbarBadge(saved)
  render()
}

function refreshTabStatusSoon(): void {
  setTimeout(() => {
    void (async () => {
      const fresh = await queryActiveTabStatus()
      tabStatus = fresh
      if (!isEditingNumericInput()) {
        render()
      }
    })()
  }, 140)
}

function updateCopyButtonLabel(): void {
  const btn = document.getElementById('copy-prompt-btn')
  if (!btn) return
  if (settings.effectiveWage === null) {
    btn.textContent = copiedPrompt ? 'Copied Wage Prompt!' : 'Copy Wage Prompt'
  } else {
    btn.textContent = copiedPrompt ? 'Copied!' : 'Copy Wage Prompt'
  }
}

async function copyWagePrompt(): Promise<void> {
  try {
    await navigator.clipboard.writeText(WAGE_PROMPT)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = WAGE_PROMPT
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
  copiedPrompt = true
  updateCopyButtonLabel()
  if (copiedTimer !== null) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedTimer = null
    copiedPrompt = false
    // Update button text in place so we never steal focus from an active input
    updateCopyButtonLabel()
  }, 1800)
}

function createCurrencyOptions(selected: CurrencyCode): string {
  return SORTED_CURRENCIES.map(
    (c) =>
      `<option value="${c.code}" ${c.code === selected ? 'selected' : ''}>${c.code} (${c.symbol})</option>`
  ).join('')
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderSamplePreviewHtml(wage: number, currency: CurrencyCode, mode: DisplayMode, visual: VisualStyle): string {
  const sample = getSamplePriceForCurrency(currency)
  const tc = calculateTimeCost(
    { amount: sample.amount, currency },
    { ...settings, effectiveWage: wage, homeCurrency: currency }
  )
  if (!tc) return ''
  return `<span class="preview-price">${escapeHtml(sample.display)}</span><span class="preview-cost">${escapeHtml(formatCostAnnotation(tc, mode, visual))}</span>`
}

function renderOnboarding(): void {
  const parsedDraft = Number(wageDraft)
  const sampleValid = Number.isFinite(parsedDraft) && parsedDraft > 0
  const previewHtml = sampleValid
    ? renderSamplePreviewHtml(parsedDraft, currencyDraft, 'inline', 'subtle')
    : ''

  app.innerHTML = `
    <header class="header">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">C</span>
        <span class="brand-name">Cashmere</span>
      </div>
      <span class="muted">Asleep until configured</span>
    </header>

    <section class="card">
      <div class="section-label">Set your Effective Wage</div>
      <p class="muted" style="margin:0">
        Enter your true after-tax, all-in hourly Effective Wage. Cashmere stays completely asleep on every page until you save it.
      </p>

      <form id="setup-form" style="display:flex;flex-direction:column;gap:8px">
        <div class="field-row">
          <input
            id="wage-input"
            class="input"
            type="number"
            inputmode="decimal"
            min="0.01"
            step="0.01"
            placeholder="e.g. 24.50 / hr"
            value="${escapeHtml(wageDraft)}"
            aria-label="Effective Wage per hour"
            required
          />
          <select id="currency-select" class="select" aria-label="Home currency">
            ${createCurrencyOptions(currencyDraft)}
          </select>
        </div>

        ${previewHtml ? `<div class="preview">${previewHtml}</div>` : ''}

        <button type="submit" class="btn btn-primary">Save &amp; Wake Open Tabs</button>
      </form>
    </section>

    <section class="card">
      <div class="section-label">Not sure of your Effective Wage?</div>
      <p class="muted" style="margin:0">
        Copy our Wage Prompt and paste it into any AI chat. It asks 1–2 easy questions at a time to factor in taxes, real hours, and PTO.
      </p>
      <div class="row">
        <button id="copy-prompt-btn" type="button" class="btn" style="flex:1">
          ${copiedPrompt ? 'Copied Wage Prompt!' : 'Copy Wage Prompt'}
        </button>
        <button id="toggle-prompt-btn" type="button" class="btn btn-sm">
          ${showPromptPreview ? 'Hide' : 'Preview'}
        </button>
      </div>
      ${showPromptPreview ? `<pre class="prompt-preview">${escapeHtml(WAGE_PROMPT)}</pre>` : ''}
    </section>

    <div class="footer-note">100% offline · zero tracking · open-source (MIT)</div>
  `

  const wageInput = document.getElementById('wage-input') as HTMLInputElement
  const currSelect = document.getElementById('currency-select') as HTMLSelectElement
  const form = document.getElementById('setup-form') as HTMLFormElement

  wageInput.addEventListener('input', () => {
    wageDraft = wageInput.value
    const val = Number(wageDraft)
    const existingPreview = form.querySelector('.preview')
    if (Number.isFinite(val) && val > 0) {
      const html = renderSamplePreviewHtml(val, currencyDraft, 'inline', 'subtle')
      if (html) {
        if (existingPreview) {
          existingPreview.innerHTML = html
        } else {
          const div = document.createElement('div')
          div.className = 'preview'
          div.innerHTML = html
          form.insertBefore(div, form.querySelector('button[type="submit"]'))
        }
        return
      }
    }
    existingPreview?.remove()
  })

  currSelect.addEventListener('change', () => {
    currencyDraft = currSelect.value as CurrencyCode
    render()
  })

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const parsed = Number(wageInput.value)
    if (!Number.isFinite(parsed) || parsed <= 0) return
    void persist({
      effectiveWage: Math.round(parsed * 100) / 100,
      homeCurrency: currencyDraft,
      enabled: true,
    })
  })

  document.getElementById('copy-prompt-btn')?.addEventListener('click', () => {
    void copyWagePrompt()
  })
  document.getElementById('toggle-prompt-btn')?.addEventListener('click', () => {
    showPromptPreview = !showPromptPreview
    render()
  })
}

function buildSiteStatusLabel(override: SiteOverrideValue): { text: string; active: boolean } {
  if (!settings.enabled) {
    return { text: 'Paused globally', active: false }
  }
  if (override === 'force_off') {
    return { text: 'Disabled on this site', active: false }
  }
  const count = tabStatus.annotatedCount
  const countSuffix =
    typeof count === 'number' && count > 0
      ? ` · ${count} ${count === 1 ? 'price' : 'prices'}`
      : ''

  if (override === 'force_on') {
    return { text: `Always on${countSuffix}`, active: true }
  }
  if (tabStatus.autoDetectedCommerce === true) {
    return { text: `Shopping page${countSuffix}`, active: true }
  }
  if (tabStatus.autoDetectedCommerce === false) {
    return { text: 'Asleep (non-shopping)', active: false }
  }
  return { text: 'Automatic detection', active: false }
}

function renderOverview(): string {
  const override = tabStatus.hostname
    ? getSiteOverride(settings, tabStatus.hostname)
    : 'auto'
  const statusInfo = buildSiteStatusLabel(override)
  const previewHtml =
    settings.effectiveWage !== null
      ? renderSamplePreviewHtml(
          settings.effectiveWage,
          settings.homeCurrency,
          settings.displayMode,
          settings.visualStyle
        )
      : ''

  return `
    ${
      tabStatus.hostname
        ? `<section class="card">
            <div class="row">
              <div>
                <div class="section-label">Site Override</div>
                <div class="site-host" title="${escapeHtml(tabStatus.hostname)}">${escapeHtml(tabStatus.hostname)}</div>
              </div>
              <span class="${statusInfo.active ? 'badge-ok' : 'muted'}">${escapeHtml(statusInfo.text)}</span>
            </div>
            <div class="segmented" role="group" aria-label="Site Override for ${escapeHtml(tabStatus.hostname)}">
              <button type="button" data-override="force_off" aria-pressed="${override === 'force_off'}">Off</button>
              <button type="button" data-override="auto" aria-pressed="${override === 'auto'}">Auto</button>
              <button type="button" data-override="force_on" aria-pressed="${override === 'force_on'}">Always On</button>
            </div>
          </section>`
        : ''
    }

    <section class="card">
      <div class="row">
        <span class="section-label">Effective Wage</span>
        <button id="copy-prompt-btn" type="button" class="btn btn-sm">
          ${copiedPrompt ? 'Copied!' : 'Copy Wage Prompt'}
        </button>
      </div>
      <div class="field-row">
        <input
          id="quick-wage"
          class="input"
          type="number"
          inputmode="decimal"
          min="0.01"
          step="0.01"
          value="${settings.effectiveWage ?? ''}"
          aria-label="Effective Wage per hour"
        />
        <select id="quick-currency" class="select" aria-label="Home currency">
          ${createCurrencyOptions(settings.homeCurrency)}
        </select>
      </div>
      ${previewHtml ? `<div id="overview-preview" class="preview">${previewHtml}</div>` : '<div id="overview-preview" class="preview" style="display:none"></div>'}
    </section>

    <div class="footer-note">100% offline · zero layout shift · MIT</div>
  `
}

function describeTightSpaceBehavior(mode: DisplayMode, behavior: TightSpaceBehavior): string {
  if (mode === 'floating') {
    if (behavior === 'hover') {
      return 'Shows a subtle underline and reveals the Time Cost on hover instead of covering nearby text.'
    }
    if (behavior === 'floating') {
      return 'Moves the floating badge to any clear side (including above or below); hovers if all sides are crowded.'
    }
    return 'Shows nothing when a floating badge would cover surrounding text.'
  }
  if (behavior === 'hover') {
    return 'Shows a subtle underline and reveals the Time Cost on hover when inline placement won’t fit.'
  }
  if (behavior === 'floating') {
    return 'Places a floating badge on a clear side when inline won’t fit; hovers if all sides are crowded.'
  }
  return 'Shows nothing when inline placement won’t fit cleanly.'
}

function renderSettings(): string {
  const overrideEntries = Object.entries(settings.siteOverrides)
  const tightSpaceLabel =
    settings.displayMode === 'floating' ? 'When a badge would cover text' : 'Tight or crowded spaces'
  const tightSpaceHint = describeTightSpaceBehavior(
    settings.displayMode,
    settings.tightSpaceBehavior
  )

  return `
    <section class="card">
      <div class="setting-item">
        <label class="section-label" for="display-mode">Display Mode</label>
        <select id="display-mode" class="select">
          <option value="inline" ${settings.displayMode === 'inline' ? 'selected' : ''}>Inline next to price (Default)</option>
          <option value="floating" ${settings.displayMode === 'floating' ? 'selected' : ''}>Floating badge</option>
          <option value="replace" ${settings.displayMode === 'replace' ? 'selected' : ''}>Replace price (hover reveals price)</option>
          <option value="hover" ${settings.displayMode === 'hover' ? 'selected' : ''}>Hover-only</option>
        </select>
      </div>

      ${
        settings.displayMode !== 'hover'
          ? `<div class="setting-item">
              <label class="section-label" for="tight-space-behavior">${tightSpaceLabel}</label>
              <select id="tight-space-behavior" class="select">
                <option value="hover" ${settings.tightSpaceBehavior === 'hover' ? 'selected' : ''}>Show on hover (Default)</option>
                <option value="floating" ${settings.tightSpaceBehavior === 'floating' ? 'selected' : ''}>Float in open space</option>
                <option value="hide" ${settings.tightSpaceBehavior === 'hide' ? 'selected' : ''}>Show nothing</option>
              </select>
              <div class="muted">${tightSpaceHint}</div>
            </div>`
          : ''
      }

      <div class="setting-item">
        <label class="section-label" for="visual-style">Visual Style</label>
        <select id="visual-style" class="select">
          <option value="subtle" ${settings.visualStyle === 'subtle' ? 'selected' : ''}>Subtle text (Default)</option>
          <option value="pill" ${settings.visualStyle === 'pill' ? 'selected' : ''}>Soft neutral pill</option>
        </select>
      </div>

      <div class="setting-item">
        <label class="section-label" for="time-format">Time Cost Format</label>
        <select id="time-format" class="select">
          <option value="hours_minutes" ${settings.timeFormat === 'hours_minutes' ? 'selected' : ''}>Hours &amp; minutes (1h 32m)</option>
          <option value="decimal_hours" ${settings.timeFormat === 'decimal_hours' ? 'selected' : ''}>Decimal hours (1.5h)</option>
        </select>
      </div>
    </section>

    <section class="card">
      <div class="setting-inline">
        <div>
          <div style="font-weight:500">Workdays for large purchases</div>
          <div class="muted">e.g. 2 workdays instead of 16h</div>
        </div>
        <input id="use-workdays" class="toggle" type="checkbox" ${settings.useWorkdays ? 'checked' : ''} />
      </div>

      ${
        settings.useWorkdays
          ? `<div class="setting-inline">
              <label for="hours-per-workday" class="muted">Hours per workday</label>
              <input id="hours-per-workday" class="input input-compact" type="number" min="1" max="24" step="0.5" value="${settings.hoursPerWorkday}" />
            </div>`
          : ''
      }

      <div class="setting-inline">
        <div>
          <div style="font-weight:500">Show Time Costs under 1m</div>
          <div class="muted">Display &lt;1m for tiny prices</div>
        </div>
        <input id="show-sub-minute" class="toggle" type="checkbox" ${settings.showUnderOneMinute ? 'checked' : ''} />
      </div>

      ${
        !settings.showUnderOneMinute
          ? `<div class="setting-inline">
              <label for="min-threshold" class="muted">Hide below (minutes)</label>
              <input id="min-threshold" class="input input-compact" type="number" min="0" max="600" step="1" value="${settings.minMinutesThreshold}" />
            </div>`
          : ''
      }

      <div class="setting-inline">
        <div>
          <div style="font-weight:500">Convert foreign currencies</div>
          <div class="muted">Offline USD-pivot table (40 currencies)</div>
        </div>
        <input id="convert-foreign" class="toggle" type="checkbox" ${settings.convertForeignCurrencies ? 'checked' : ''} />
      </div>
    </section>

    ${
      overrideEntries.length > 0
        ? `<section class="card">
            <div class="section-label">Saved Site Overrides</div>
            <div class="overrides-list">
              ${overrideEntries
                .map(
                  ([host, mode]) => `
                  <div class="override-row">
                    <span>${escapeHtml(host)} · <strong>${mode === 'force_on' ? 'On' : 'Off'}</strong></span>
                    <button type="button" class="btn btn-sm" data-remove-override="${escapeHtml(host)}">Reset</button>
                  </div>`
                )
                .join('')}
            </div>
          </section>`
        : ''
    }
  `
}

function render(): void {
  if (settings.effectiveWage === null) {
    renderOnboarding()
    return
  }

  app.innerHTML = `
    <header class="header">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">C</span>
        <span class="brand-name">Cashmere</span>
      </div>
      <div class="header-controls">
        <span class="shortcut" title="Keyboard shortcut to toggle Cashmere (Alt+Shift+C)">${escapeHtml(SHORTCUT_LABEL)}</span>
        <input
          id="global-enabled"
          class="toggle"
          type="checkbox"
          aria-label="Enable Cashmere globally"
          ${settings.enabled ? 'checked' : ''}
        />
      </div>
    </header>

    <nav class="tabs" role="tablist">
      <button id="tab-overview" type="button" class="tab-btn" role="tab" aria-selected="${activeTab === 'overview'}">Overview</button>
      <button id="tab-settings" type="button" class="tab-btn" role="tab" aria-selected="${activeTab === 'settings'}">Settings</button>
    </nav>

    ${activeTab === 'overview' ? renderOverview() : renderSettings()}
  `

  document.getElementById('global-enabled')?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked
    void persist({ enabled: checked }).then(() => refreshTabStatusSoon())
  })

  document.getElementById('tab-overview')?.addEventListener('click', () => {
    activeTab = 'overview'
    render()
  })
  document.getElementById('tab-settings')?.addEventListener('click', () => {
    activeTab = 'settings'
    render()
  })

  if (activeTab === 'overview') {
    app.querySelectorAll<HTMLButtonElement>('button[data-override]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.override as SiteOverrideValue
        if (!tabStatus.hostname) return
        void persistFull(withSiteOverride(settings, tabStatus.hostname, val)).then(() =>
          refreshTabStatusSoon()
        )
      })
    })

    const wageEl = document.getElementById('quick-wage') as HTMLInputElement | null
    const previewEl = document.getElementById('overview-preview') as HTMLDivElement | null

    const commitQuickWage = (rerender: boolean) => {
      if (!wageEl) return
      const parsed = Number(wageEl.value)
      if (!Number.isFinite(parsed) || parsed <= 0) return
      const rounded = Math.round(parsed * 100) / 100
      if (rounded === settings.effectiveWage) return
      void persist({ effectiveWage: rounded }, { rerender })
    }

    wageEl?.addEventListener('input', () => {
      const parsed = Number(wageEl.value)
      if (previewEl) {
        if (Number.isFinite(parsed) && parsed > 0) {
          const html = renderSamplePreviewHtml(
            parsed,
            settings.homeCurrency,
            settings.displayMode,
            settings.visualStyle
          )
          previewEl.innerHTML = html
          previewEl.style.display = html ? '' : 'none'
        } else {
          previewEl.style.display = 'none'
        }
      }
      if (wageSaveTimer !== null) clearTimeout(wageSaveTimer)
      wageSaveTimer = setTimeout(() => {
        wageSaveTimer = null
        commitQuickWage(false)
      }, 350)
    })

    wageEl?.addEventListener('change', () => {
      if (wageSaveTimer !== null) {
        clearTimeout(wageSaveTimer)
        wageSaveTimer = null
      }
      commitQuickWage(false)
    })

    const currEl = document.getElementById('quick-currency') as HTMLSelectElement | null
    currEl?.addEventListener('change', () => {
      void persist({ homeCurrency: currEl.value as CurrencyCode })
    })

    document.getElementById('copy-prompt-btn')?.addEventListener('click', () => {
      void copyWagePrompt()
    })
  } else {
    document.getElementById('display-mode')?.addEventListener('change', (e) => {
      void persist({ displayMode: (e.target as HTMLSelectElement).value as DisplayMode })
    })
    document.getElementById('tight-space-behavior')?.addEventListener('change', (e) => {
      void persist({
        tightSpaceBehavior: (e.target as HTMLSelectElement).value as TightSpaceBehavior,
      })
    })
    document.getElementById('visual-style')?.addEventListener('change', (e) => {
      void persist({ visualStyle: (e.target as HTMLSelectElement).value as VisualStyle })
    })
    document.getElementById('time-format')?.addEventListener('change', (e) => {
      void persist({ timeFormat: (e.target as HTMLSelectElement).value as TimeFormat })
    })
    document.getElementById('use-workdays')?.addEventListener('change', (e) => {
      void persist({ useWorkdays: (e.target as HTMLInputElement).checked })
    })
    document.getElementById('hours-per-workday')?.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLInputElement).value)
      if (Number.isFinite(v) && v >= 1 && v <= 24) {
        void persist({ hoursPerWorkday: v }, { rerender: false })
      }
    })
    document.getElementById('show-sub-minute')?.addEventListener('change', (e) => {
      void persist({ showUnderOneMinute: (e.target as HTMLInputElement).checked })
    })
    document.getElementById('min-threshold')?.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLInputElement).value)
      if (Number.isFinite(v) && v >= 0) {
        void persist({ minMinutesThreshold: v }, { rerender: false })
      }
    })
    document.getElementById('convert-foreign')?.addEventListener('change', (e) => {
      void persist({ convertForeignCurrencies: (e.target as HTMLInputElement).checked })
    })
    app.querySelectorAll<HTMLButtonElement>('button[data-remove-override]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const host = btn.dataset.removeOverride
        if (host) {
          void persistFull(withSiteOverride(settings, host, 'auto')).then(() =>
            refreshTabStatusSoon()
          )
        }
      })
    })
  }
}

// Flush pending debounced wage input if popup closes mid-typing
window.addEventListener('pagehide', () => {
  if (wageSaveTimer !== null) {
    clearTimeout(wageSaveTimer)
    wageSaveTimer = null
    const wageEl = document.getElementById('quick-wage') as HTMLInputElement | null
    if (wageEl) {
      const parsed = Number(wageEl.value)
      if (Number.isFinite(parsed) && parsed > 0) {
        const rounded = Math.round(parsed * 100) / 100
        if (rounded !== settings.effectiveWage) {
          void persist({ effectiveWage: rounded }, { rerender: false })
        }
      }
    }
  }
})

void (async () => {
  const [loaded, tab] = await Promise.all([readSettings(), queryActiveTabStatus()])
  settings = loaded
  currencyDraft = loaded.homeCurrency
  tabStatus = tab
  render()

  subscribeSettings(
    loaded.revision,
    (updated) => {
      const wageSwitchedState =
        (settings.effectiveWage === null) !== (updated.effectiveWage === null)
      settings = updated
      if (wageSwitchedState || !isEditingNumericInput()) {
        render()
      }
    },
    loaded
  )
})()
