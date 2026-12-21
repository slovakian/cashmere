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
let showPromptPreview = false
let wageDraft = ''
let currencyDraft: CurrencyCode = 'USD'

async function persist(patch: Partial<CashmereSettings>): Promise<void> {
  const next = await writeSettings({
    ...settings,
    ...patch,
    revision: settings.revision + 1,
  })
  settings = next
  await updateToolbarBadge(next)
  render()
}

async function persistFull(nextSettings: CashmereSettings): Promise<void> {
  const saved = await writeSettings(nextSettings)
  settings = saved
  await updateToolbarBadge(saved)
  render()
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
  render()
  setTimeout(() => {
    copiedPrompt = false
    render()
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

function renderOnboarding(): void {
  const parsedDraft = Number(wageDraft)
  const sampleValid = Number.isFinite(parsedDraft) && parsedDraft > 0
  const previewSettings: CashmereSettings = {
    ...settings,
    effectiveWage: sampleValid ? parsedDraft : null,
    homeCurrency: currencyDraft,
  }
  const sampleCost = sampleValid
    ? calculateTimeCost({ amount: 29.99, currency: currencyDraft }, previewSettings)
    : null
  const sym = CURRENCY_TABLE[currencyDraft].symbol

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

        ${
          sampleCost
            ? `<div class="preview">
                <span class="preview-price">${escapeHtml(sym)}29.99</span>
                <span class="preview-cost">${escapeHtml(formatCostAnnotation(sampleCost, 'inline', 'subtle'))}</span>
              </div>`
            : ''
        }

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
      const tc = calculateTimeCost(
        { amount: 29.99, currency: currencyDraft },
        { ...settings, effectiveWage: val, homeCurrency: currencyDraft }
      )
      if (tc) {
        const html = `<span class="preview-price">${escapeHtml(CURRENCY_TABLE[currencyDraft].symbol)}29.99</span><span class="preview-cost">${escapeHtml(formatCostAnnotation(tc, 'inline', 'subtle'))}</span>`
        if (existingPreview) {
          existingPreview.innerHTML = html
        } else {
          const div = document.createElement('div')
          div.className = 'preview'
          div.innerHTML = html
          form.insertBefore(div, form.querySelector('button[type="submit"]'))
        }
      }
    } else {
      existingPreview?.remove()
    }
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

function renderOverview(): string {
  const sym = CURRENCY_TABLE[settings.homeCurrency].symbol
  const samplePrice = settings.homeCurrency === 'JPY' || settings.homeCurrency === 'KRW' ? 5000 : 29.99
  const sampleCost = calculateTimeCost(
    { amount: samplePrice, currency: settings.homeCurrency },
    settings
  )
  const override = tabStatus.hostname
    ? getSiteOverride(settings, tabStatus.hostname)
    : 'auto'

  const autoLabel =
    tabStatus.autoDetectedCommerce === true
      ? 'Shopping page detected'
      : tabStatus.autoDetectedCommerce === false
        ? 'Asleep (non-shopping page)'
        : 'Automatic detection'

  return `
    ${
      tabStatus.hostname
        ? `<section class="card">
            <div class="row">
              <div>
                <div class="section-label">Site Override</div>
                <div class="site-host" title="${escapeHtml(tabStatus.hostname)}">${escapeHtml(tabStatus.hostname)}</div>
              </div>
              <span class="muted">${escapeHtml(autoLabel)}</span>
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
      ${
        sampleCost
          ? `<div class="preview">
              <span class="preview-price">${escapeHtml(sym)}${samplePrice}</span>
              <span class="preview-cost">${escapeHtml(
                formatCostAnnotation(sampleCost, settings.displayMode, settings.visualStyle)
              )}</span>
            </div>`
          : ''
      }
    </section>

    <div class="footer-note">100% offline · zero layout shift · MIT</div>
  `
}

function renderSettings(): string {
  const overrideEntries = Object.entries(settings.siteOverrides)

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
        <span class="shortcut" title="Keyboard shortcut to toggle Cashmere">Alt+Shift+C</span>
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
    void persist({ enabled: checked })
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
        void persistFull(withSiteOverride(settings, tabStatus.hostname, val))
      })
    })

    const wageEl = document.getElementById('quick-wage') as HTMLInputElement | null
    wageEl?.addEventListener('change', () => {
      const parsed = Number(wageEl.value)
      if (Number.isFinite(parsed) && parsed > 0) {
        void persist({ effectiveWage: Math.round(parsed * 100) / 100 })
      }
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
        void persist({ hoursPerWorkday: v })
      }
    })
    document.getElementById('show-sub-minute')?.addEventListener('change', (e) => {
      void persist({ showUnderOneMinute: (e.target as HTMLInputElement).checked })
    })
    document.getElementById('min-threshold')?.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLInputElement).value)
      if (Number.isFinite(v) && v >= 0) {
        void persist({ minMinutesThreshold: v })
      }
    })
    document.getElementById('convert-foreign')?.addEventListener('change', (e) => {
      void persist({ convertForeignCurrencies: (e.target as HTMLInputElement).checked })
    })
    app.querySelectorAll<HTMLButtonElement>('button[data-remove-override]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const host = btn.dataset.removeOverride
        if (host) {
          void persistFull(withSiteOverride(settings, host, 'auto'))
        }
      })
    })
  }
}

void (async () => {
  const [loaded, tab] = await Promise.all([readSettings(), queryActiveTabStatus()])
  settings = loaded
  currencyDraft = loaded.homeCurrency
  tabStatus = tab
  render()

  subscribeSettings(loaded.revision, (updated) => {
    settings = updated
    render()
  })
})()
