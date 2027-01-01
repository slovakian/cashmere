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
  areSettingsEqual,
  mutateSettings,
  queryActiveTabStatus,
  readSettings,
  subscribeSettings,
  updateToolbarBadge,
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
const statusRegion = document.getElementById('popup-status') as HTMLElement | null

type FocusAnchor =
  | { readonly kind: 'id'; readonly id: string }
  | { readonly kind: 'override'; readonly value: SiteOverrideValue }
  | { readonly kind: 'override_reset'; readonly index: number }

let pendingFocusAnchor: FocusAnchor | null = null

function announceStatus(message: string): void {
  if (!statusRegion) return
  statusRegion.textContent = ''
  // Force screen-reader live-region update cleanly even for repeated identical messages
  queueMicrotask(() => {
    if (!disposed && statusRegion) {
      statusRegion.textContent = message
    }
  })
}

function captureFocusAnchor(): FocusAnchor | null {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || !app.contains(active)) return null
  if (active.id) {
    return { kind: 'id', id: active.id }
  }
  const overrideVal = active.dataset.override as SiteOverrideValue | undefined
  if (overrideVal) {
    return { kind: 'override', value: overrideVal }
  }
  if (active.dataset.removeOverride !== undefined) {
    const buttons = Array.from(app.querySelectorAll<HTMLButtonElement>('button[data-remove-override]'))
    const idx = buttons.indexOf(active as HTMLButtonElement)
    return { kind: 'override_reset', index: Math.max(0, idx) }
  }
  return null
}

function restoreFocusAnchor(anchor: FocusAnchor | null): void {
  if (!anchor) return
  if (anchor.kind === 'id') {
    const el = document.getElementById(anchor.id)
    if (el instanceof HTMLElement) {
      el.focus({ preventScroll: false })
    }
    return
  }
  if (anchor.kind === 'override') {
    const btn = app.querySelector<HTMLButtonElement>(`button[data-override="${anchor.value}"]`)
    btn?.focus({ preventScroll: false })
    return
  }
  const remaining = Array.from(app.querySelectorAll<HTMLButtonElement>('button[data-remove-override]'))
  if (remaining.length > 0) {
    const nextBtn = remaining[Math.min(anchor.index, remaining.length - 1)]
    nextBtn?.focus({ preventScroll: false })
  } else {
    document.getElementById('convert-foreign')?.focus({ preventScroll: false })
  }
}

type PopupViewState =
  | { readonly kind: 'loading' }
  | {
      readonly kind: 'onboarding'
      wageDraft: string
      currencyDraft: CurrencyCode
      showPromptPreview: boolean
    }
  | {
      readonly kind: 'configured'
      activeTab: 'overview' | 'settings'
    }

type DebouncedWageState =
  | { readonly kind: 'idle' }
  | {
      readonly kind: 'pending'
      readonly timerId: ReturnType<typeof setTimeout>
      readonly rawValue: string
    }

type TabStatusRefreshState =
  | { readonly kind: 'idle'; readonly seq: number }
  | {
      readonly kind: 'scheduled'
      readonly timerId: ReturnType<typeof setTimeout>
      readonly seq: number
    }
  | { readonly kind: 'fetching'; readonly seq: number }

type CopyFeedbackState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'copying' }
  | { readonly kind: 'copied'; readonly timerId: ReturnType<typeof setTimeout> }

let settings: CashmereSettings = { ...DEFAULT_SETTINGS, siteOverrides: {} }
let appliedRevision = -1
let tabStatus: ActiveTabStatus = {
  tabId: null,
  hostname: '',
  autoDetectedCommerce: null,
  annotatedCount: null,
}
let viewState: PopupViewState = { kind: 'loading' }
let debouncedWageState: DebouncedWageState = { kind: 'idle' }
let tabRefreshState: TabStatusRefreshState = { kind: 'idle', seq: 0 }
let copyState: CopyFeedbackState = { kind: 'idle' }
let disposed = false

const IS_MAC =
  typeof navigator !== 'undefined' &&
  /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)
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

function syncViewStateForSettings(next: CashmereSettings): void {
  if (next.effectiveWage === null) {
    if (viewState.kind !== 'onboarding') {
      viewState = {
        kind: 'onboarding',
        wageDraft: '',
        currencyDraft: next.homeCurrency,
        showPromptPreview: false,
      }
    }
    return
  }
  if (viewState.kind !== 'configured') {
    viewState = {
      kind: 'configured',
      activeTab: 'overview',
    }
  }
}

function cancelPendingWageSave(): void {
  if (debouncedWageState.kind === 'pending') {
    clearTimeout(debouncedWageState.timerId)
    debouncedWageState = { kind: 'idle' }
  }
}

function parsePositiveWage(raw: string): number | null {
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  const rounded = Math.round(parsed * 100) / 100
  return rounded > 0 ? rounded : null
}

function flushPendingWageSave(rerender = false): Promise<void> {
  if (debouncedWageState.kind !== 'pending') return Promise.resolve()
  const { timerId, rawValue } = debouncedWageState
  clearTimeout(timerId)
  debouncedWageState = { kind: 'idle' }
  const rounded = parsePositiveWage(rawValue)
  if (rounded === null) return Promise.resolve()
  return applySettingsMutation(
    (current) => (current.effectiveWage === rounded ? null : { ...current, effectiveWage: rounded }),
    { rerender }
  )
}

function scheduleWageSave(rawValue: string): void {
  cancelPendingWageSave()
  const timerId = setTimeout(() => {
    if (disposed || debouncedWageState.kind !== 'pending' || debouncedWageState.timerId !== timerId) {
      return
    }
    void flushPendingWageSave(false)
  }, 350)
  debouncedWageState = { kind: 'pending', timerId, rawValue }
}

/**
 * Serialized atomic settings mutation via `mutateSettings` so rapid toggle/select/override
 * edits never reuse the same revision or overwrite each other.
 */
async function applySettingsMutation(
  updater: (current: CashmereSettings) => CashmereSettings | null,
  options: { rerender?: boolean } = {}
): Promise<void> {
  const saved = await mutateSettings(updater)
  if (disposed) return
  if (saved.revision >= appliedRevision) {
    settings = saved
    appliedRevision = saved.revision
    syncViewStateForSettings(saved)
  }
  await updateToolbarBadge(saved)
  if (disposed) return
  if (options.rerender !== false) {
    render()
  }
}

function persist(
  patch: Partial<CashmereSettings>,
  options: { rerender?: boolean } = {}
): Promise<void> {
  return applySettingsMutation((current) => ({ ...current, ...patch }), options)
}

function cancelTabStatusRefresh(): void {
  if (tabRefreshState.kind === 'scheduled') {
    clearTimeout(tabRefreshState.timerId)
  }
  tabRefreshState = { kind: 'idle', seq: tabRefreshState.seq + 1 }
}

function updateSiteStatusBadgeInPlace(): boolean {
  const badge = document.getElementById('site-status-badge')
  if (!badge || !tabStatus.hostname) return false
  const override = getSiteOverride(settings, tabStatus.hostname)
  const statusInfo = buildSiteStatusLabel(override)
  badge.className = statusInfo.active ? 'badge-ok' : 'muted'
  badge.textContent = statusInfo.text
  return true
}

function refreshTabStatusSoon(): void {
  if (disposed) return
  if (tabRefreshState.kind === 'scheduled') {
    clearTimeout(tabRefreshState.timerId)
  }
  const seq = tabRefreshState.seq + 1
  const timerId = setTimeout(() => {
    if (disposed || tabRefreshState.kind !== 'scheduled' || tabRefreshState.seq !== seq) return
    tabRefreshState = { kind: 'fetching', seq }
    void (async () => {
      const fresh = await queryActiveTabStatus()
      if (disposed || tabRefreshState.kind !== 'fetching' || tabRefreshState.seq !== seq) return
      tabRefreshState = { kind: 'idle', seq }
      const hostChanged = fresh.hostname !== tabStatus.hostname
      tabStatus = fresh
      // Update badge in place when hostname is unchanged so keyboard focus is NEVER disturbed!
      if (!hostChanged && updateSiteStatusBadgeInPlace()) {
        return
      }
      if (!isEditingNumericInput()) {
        render()
      }
    })()
  }, 140)
  tabRefreshState = { kind: 'scheduled', timerId, seq }
}

function updateCopyButtonLabel(): void {
  const btn = document.getElementById('copy-prompt-btn')
  if (!btn) return
  const copied = copyState.kind === 'copied'
  if (settings.effectiveWage === null) {
    btn.textContent = copied ? 'Copied Wage Prompt!' : 'Copy Wage Prompt'
  } else {
    btn.textContent = copied ? 'Copied!' : 'Copy Wage Prompt'
  }
}

function cancelCopyTimer(): void {
  if (copyState.kind === 'copied') {
    clearTimeout(copyState.timerId)
  }
  copyState = { kind: 'idle' }
}

async function copyWagePrompt(): Promise<void> {
  if (disposed) return
  if (copyState.kind === 'copied') {
    clearTimeout(copyState.timerId)
  }
  copyState = { kind: 'copying' }
  const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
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
    prevFocused?.focus()
  }
  if (disposed) return
  const timerId = setTimeout(() => {
    if (disposed || copyState.kind !== 'copied' || copyState.timerId !== timerId) return
    copyState = { kind: 'idle' }
    // Update button text in place so we never steal focus from an active input
    updateCopyButtonLabel()
  }, 1800)
  copyState = { kind: 'copied', timerId }
  updateCopyButtonLabel()
  announceStatus('Wage Prompt copied to clipboard')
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

function renderOnboarding(state: Extract<PopupViewState, { kind: 'onboarding' }>): void {
  const parsedDraft = Number(state.wageDraft)
  const sampleValid = Number.isFinite(parsedDraft) && parsedDraft > 0
  const previewHtml = sampleValid
    ? renderSamplePreviewHtml(parsedDraft, state.currencyDraft, 'inline', 'subtle')
    : ''
  const copied = copyState.kind === 'copied'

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
            value="${escapeHtml(state.wageDraft)}"
            aria-label="Effective Wage per hour"
            required
          />
          <select id="currency-select" class="select" aria-label="Home currency">
            ${createCurrencyOptions(state.currencyDraft)}
          </select>
        </div>

        ${previewHtml ? `<div class="preview">${previewHtml}</div>` : ''}

        <button id="setup-submit-btn" type="submit" class="btn btn-primary">Save &amp; Wake Open Tabs</button>
      </form>
    </section>

    <section class="card">
      <div class="section-label">Not sure of your Effective Wage?</div>
      <p class="muted" style="margin:0">
        Copy our Wage Prompt and paste it into any AI chat. It asks 1–2 easy questions at a time to factor in taxes, real hours, and PTO.
      </p>
      <div class="row">
        <button id="copy-prompt-btn" type="button" class="btn" style="flex:1">
          ${copied ? 'Copied Wage Prompt!' : 'Copy Wage Prompt'}
        </button>
        <button
          id="toggle-prompt-btn"
          type="button"
          class="btn btn-sm"
          aria-expanded="${state.showPromptPreview}"
          aria-controls="onboarding-prompt-preview"
          aria-label="${state.showPromptPreview ? 'Hide Wage Prompt preview' : 'Preview Wage Prompt'}"
        >
          ${state.showPromptPreview ? 'Hide' : 'Preview'}
        </button>
      </div>
      ${state.showPromptPreview ? `<pre id="onboarding-prompt-preview" class="prompt-preview">${escapeHtml(WAGE_PROMPT)}</pre>` : ''}
    </section>

    <div class="footer-note">100% offline · zero tracking · open-source (MIT)</div>
  `

  const wageInput = document.getElementById('wage-input') as HTMLInputElement
  const currSelect = document.getElementById('currency-select') as HTMLSelectElement
  const form = document.getElementById('setup-form') as HTMLFormElement

  wageInput.addEventListener('input', () => {
    state.wageDraft = wageInput.value
    const val = Number(state.wageDraft)
    const existingPreview = form.querySelector('.preview')
    if (Number.isFinite(val) && val > 0) {
      const html = renderSamplePreviewHtml(val, state.currencyDraft, 'inline', 'subtle')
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
    state.currencyDraft = currSelect.value as CurrencyCode
    render()
  })

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const rounded = parsePositiveWage(wageInput.value)
    if (rounded === null) return
    pendingFocusAnchor = { kind: 'id', id: 'tab-overview' }
    void persist({
      effectiveWage: rounded,
      homeCurrency: state.currencyDraft,
      enabled: true,
    })
  })

  document.getElementById('copy-prompt-btn')?.addEventListener('click', () => {
    void copyWagePrompt()
  })
  document.getElementById('toggle-prompt-btn')?.addEventListener('click', () => {
    state.showPromptPreview = !state.showPromptPreview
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
              <span id="site-status-badge" class="${statusInfo.active ? 'badge-ok' : 'muted'}">${escapeHtml(statusInfo.text)}</span>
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
          ${copyState.kind === 'copied' ? 'Copied!' : 'Copy Wage Prompt'}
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
              <select id="tight-space-behavior" class="select" aria-describedby="tight-space-hint">
                <option value="hover" ${settings.tightSpaceBehavior === 'hover' ? 'selected' : ''}>Show on hover (Default)</option>
                <option value="floating" ${settings.tightSpaceBehavior === 'floating' ? 'selected' : ''}>Float in open space</option>
                <option value="hide" ${settings.tightSpaceBehavior === 'hide' ? 'selected' : ''}>Show nothing</option>
              </select>
              <div id="tight-space-hint" class="muted">${tightSpaceHint}</div>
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
          <label class="setting-label" for="use-workdays">Workdays for large purchases</label>
          <div id="use-workdays-desc" class="muted">e.g. 2 workdays instead of 16h</div>
        </div>
        <input id="use-workdays" class="toggle" type="checkbox" aria-describedby="use-workdays-desc" ${settings.useWorkdays ? 'checked' : ''} />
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
          <label class="setting-label" for="show-sub-minute">Show Time Costs under 1m</label>
          <div id="show-sub-minute-desc" class="muted">Display &lt;1m for tiny prices</div>
        </div>
        <input id="show-sub-minute" class="toggle" type="checkbox" aria-describedby="show-sub-minute-desc" ${settings.showUnderOneMinute ? 'checked' : ''} />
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
          <label class="setting-label" for="convert-foreign">Convert foreign currencies</label>
          <div id="convert-foreign-desc" class="muted">Offline USD-pivot table (40 currencies)</div>
        </div>
        <input id="convert-foreign" class="toggle" type="checkbox" aria-describedby="convert-foreign-desc" ${settings.convertForeignCurrencies ? 'checked' : ''} />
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
                    <button type="button" class="btn btn-sm" data-remove-override="${escapeHtml(host)}" aria-label="Reset Site Override for ${escapeHtml(host)}">Reset</button>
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
  if (disposed || viewState.kind === 'loading') return
  const focusAnchor = pendingFocusAnchor ?? captureFocusAnchor()
  pendingFocusAnchor = null

  if (viewState.kind === 'onboarding') {
    renderOnboarding(viewState)
    restoreFocusAnchor(focusAnchor)
    return
  }

  const configuredState = viewState
  const activeTab = configuredState.activeTab
  const panelId = activeTab === 'overview' ? 'panel-overview' : 'panel-settings'
  const tabId = activeTab === 'overview' ? 'tab-overview' : 'tab-settings'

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

    <div class="tabs" role="tablist" aria-label="Cashmere sections">
      <button
        id="tab-overview"
        type="button"
        class="tab-btn"
        role="tab"
        aria-selected="${activeTab === 'overview'}"
        aria-controls="panel-overview"
        tabindex="${activeTab === 'overview' ? '0' : '-1'}"
      >Overview</button>
      <button
        id="tab-settings"
        type="button"
        class="tab-btn"
        role="tab"
        aria-selected="${activeTab === 'settings'}"
        aria-controls="panel-settings"
        tabindex="${activeTab === 'settings' ? '0' : '-1'}"
      >Settings</button>
    </div>

    <div id="${panelId}" class="tab-panel" role="tabpanel" aria-labelledby="${tabId}">
      ${activeTab === 'overview' ? renderOverview() : renderSettings()}
    </div>
  `

  const selectTab = (nextTab: 'overview' | 'settings', moveFocus: boolean) => {
    if (configuredState.activeTab === nextTab) {
      if (moveFocus) {
        document.getElementById(nextTab === 'overview' ? 'tab-overview' : 'tab-settings')?.focus()
      }
      return
    }
    if (nextTab === 'settings') {
      void flushPendingWageSave(false)
    }
    configuredState.activeTab = nextTab
    if (moveFocus) {
      pendingFocusAnchor = {
        kind: 'id',
        id: nextTab === 'overview' ? 'tab-overview' : 'tab-settings',
      }
    }
    render()
  }

  document.getElementById('global-enabled')?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked
    void persist({ enabled: checked }).then(() => refreshTabStatusSoon())
  })

  const tabOverview = document.getElementById('tab-overview')
  const tabSettings = document.getElementById('tab-settings')

  tabOverview?.addEventListener('click', () => selectTab('overview', true))
  tabSettings?.addEventListener('click', () => selectTab('settings', true))

  const handleTabKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      selectTab(configuredState.activeTab === 'overview' ? 'settings' : 'overview', true)
    } else if (e.key === 'Home') {
      e.preventDefault()
      selectTab('overview', true)
    } else if (e.key === 'End') {
      e.preventDefault()
      selectTab('settings', true)
    }
  }
  tabOverview?.addEventListener('keydown', handleTabKeyDown)
  tabSettings?.addEventListener('keydown', handleTabKeyDown)

  if (activeTab === 'overview') {
    app.querySelectorAll<HTMLButtonElement>('button[data-override]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.override as SiteOverrideValue
        if (!tabStatus.hostname) return
        void applySettingsMutation((current) => withSiteOverride(current, tabStatus.hostname, val)).then(
          () => refreshTabStatusSoon()
        )
      })
    })

    const wageEl = document.getElementById('quick-wage') as HTMLInputElement | null
    const previewEl = document.getElementById('overview-preview') as HTMLDivElement | null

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
      scheduleWageSave(wageEl.value)
    })

    wageEl?.addEventListener('change', () => {
      if (debouncedWageState.kind === 'pending') {
        void flushPendingWageSave(false)
      } else {
        const rounded = parsePositiveWage(wageEl.value)
        if (rounded !== null && rounded !== settings.effectiveWage) {
          void persist({ effectiveWage: rounded }, { rerender: false })
        }
      }
    })

    const currEl = document.getElementById('quick-currency') as HTMLSelectElement | null
    currEl?.addEventListener('change', () => {
      const nextCurrency = currEl.value as CurrencyCode
      // Fold any pending debounced wage edit into the currency change so neither is lost
      let pendingWage: number | null = null
      if (debouncedWageState.kind === 'pending') {
        pendingWage = parsePositiveWage(debouncedWageState.rawValue)
        cancelPendingWageSave()
      }
      void applySettingsMutation((current) => ({
        ...current,
        homeCurrency: nextCurrency,
        ...(pendingWage !== null ? { effectiveWage: pendingWage } : {}),
      }))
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
    const resetButtons = Array.from(
      app.querySelectorAll<HTMLButtonElement>('button[data-remove-override]')
    )
    resetButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const host = btn.dataset.removeOverride
        if (host) {
          pendingFocusAnchor = { kind: 'override_reset', index: idx }
          void applySettingsMutation((current) => withSiteOverride(current, host, 'auto')).then(
            () => refreshTabStatusSoon()
          )
        }
      })
    })
  }

  restoreFocusAnchor(focusAnchor)
}

let unsubStorage: (() => void) | null = null

// Flush pending debounced wage input & tear down timers cleanly if popup closes mid-typing
window.addEventListener('pagehide', () => {
  if (debouncedWageState.kind === 'pending') {
    const rounded = parsePositiveWage(debouncedWageState.rawValue)
    cancelPendingWageSave()
    if (rounded !== null && rounded !== settings.effectiveWage) {
      void mutateSettings((current) =>
        current.effectiveWage === rounded ? null : { ...current, effectiveWage: rounded }
      )
    }
  }
  disposed = true
  cancelTabStatusRefresh()
  cancelCopyTimer()
  unsubStorage?.()
  unsubStorage = null
})

// Subscribe BEFORE initial async reads so live toggle/sync changes during popup boot are never lost
unsubStorage = subscribeSettings(0, (updated) => {
  if (disposed) return
  if (updated.revision < appliedRevision) return
  if (updated.revision === appliedRevision && areSettingsEqual(settings, updated)) return
  const wageSwitchedState =
    (settings.effectiveWage === null) !== (updated.effectiveWage === null)
  settings = updated
  appliedRevision = updated.revision
  syncViewStateForSettings(updated)
  if (wageSwitchedState && !pendingFocusAnchor) {
    pendingFocusAnchor =
      updated.effectiveWage === null
        ? { kind: 'id', id: 'wage-input' }
        : { kind: 'id', id: 'tab-overview' }
  }
  if (wageSwitchedState || !isEditingNumericInput()) {
    render()
  }
})

void (async () => {
  const [loaded, tab] = await Promise.all([readSettings(), queryActiveTabStatus()])
  if (disposed) return
  tabStatus = tab
  if (loaded.revision > appliedRevision) {
    settings = loaded
    appliedRevision = loaded.revision
    syncViewStateForSettings(loaded)
  } else if (viewState.kind === 'loading') {
    syncViewStateForSettings(settings)
  }
  render()
})()
