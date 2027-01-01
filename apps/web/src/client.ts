import {
  CURRENCY_TABLE,
  DEFAULT_SETTINGS,
  WAGE_PROMPT,
  calculateTimeCost,
  formatCostAnnotation,
  type BillingPeriod,
  type CashmereSettings,
  type CurrencyCode,
  type TimeFormat,
  type VisualStyle,
} from '@cashmere/shared'

const wageInput = document.getElementById('demo-wage') as HTMLInputElement | null
const currencySelect = document.getElementById('demo-currency') as HTMLSelectElement | null
const styleSelect = document.getElementById('demo-style') as HTMLSelectElement | null
const formatSelect = document.getElementById('demo-format') as HTMLSelectElement | null
const workdaysCheckbox = document.getElementById('demo-workdays') as HTMLInputElement | null
const copyBtn = document.getElementById('copy-wage-prompt') as HTMLButtonElement | null
const copyStatus = document.getElementById('copy-status') as HTMLElement | null

function formatPriceText(
  amount: number,
  maxAmount: number | undefined,
  period: BillingPeriod | undefined,
  symbol: string
): string {
  const fmt = (n: number) => `${symbol}${n.toLocaleString('en-US')}`
  const base = maxAmount !== undefined ? `${fmt(amount)} – ${fmt(maxAmount)}` : fmt(amount)
  if (period === 'month') return `${base}/mo`
  if (period === 'year') return `${base}/yr`
  return base
}

function updateDemo(): void {
  const rawWage = Number(wageInput?.value ?? '25')
  const effectiveWage = Number.isFinite(rawWage) && rawWage > 0 ? rawWage : null
  const homeCurrency = (currencySelect?.value ?? 'USD') as CurrencyCode
  const visualStyle = (styleSelect?.value ?? 'subtle') as VisualStyle
  const timeFormat = (formatSelect?.value ?? 'hours_minutes') as TimeFormat
  const useWorkdays = Boolean(workdaysCheckbox?.checked)

  const settings: CashmereSettings = {
    ...DEFAULT_SETTINGS,
    effectiveWage,
    homeCurrency,
    visualStyle,
    timeFormat,
    useWorkdays,
    enabled: true,
  }

  const symbol = CURRENCY_TABLE[homeCurrency]?.symbol ?? '$'

  document.querySelectorAll<HTMLElement>('[data-demo-was]').forEach((el) => {
    const amt = Number(el.dataset.demoWas)
    if (Number.isFinite(amt)) {
      el.textContent = `${symbol}${amt.toLocaleString('en-US')}`
    }
  })

  document.querySelectorAll<HTMLElement>('[data-demo-price]').forEach((priceEl) => {
    const id = priceEl.dataset.demoPrice
    const amount = Number(priceEl.dataset.amount)
    const maxRaw = priceEl.dataset.maxAmount
    const maxAmount = maxRaw ? Number(maxRaw) : undefined
    const period = (priceEl.dataset.period || undefined) as BillingPeriod | undefined

    priceEl.textContent = formatPriceText(amount, maxAmount, period, symbol)

    const costEl = document.querySelector<HTMLElement>(`[data-demo-cost="${id}"]`)
    if (!costEl) return

    const tc = calculateTimeCost(
      { amount, maxAmount, currency: homeCurrency, billingPeriod: period },
      settings
    )
    costEl.dataset.style = visualStyle
    costEl.textContent = tc ? formatCostAnnotation(tc, 'inline', visualStyle) : ''
  })
}

wageInput?.addEventListener('input', updateDemo)
wageInput?.addEventListener('change', updateDemo)
currencySelect?.addEventListener('change', updateDemo)
styleSelect?.addEventListener('change', updateDemo)
formatSelect?.addEventListener('change', updateDemo)
workdaysCheckbox?.addEventListener('change', updateDemo)

type CopyState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'copying'; readonly seq: number }
  | { readonly kind: 'copied'; readonly seq: number; readonly timerId: ReturnType<typeof setTimeout> }

let copyState: CopyState = { kind: 'idle' }
let copySeq = 0

function resetCopyFeedback(): void {
  if (copyState.kind === 'copied') {
    clearTimeout(copyState.timerId)
  }
  copyState = { kind: 'idle' }
  if (copyStatus) copyStatus.textContent = ''
  if (copyBtn) copyBtn.textContent = 'Copy Wage Prompt'
}

copyBtn?.addEventListener('click', () => {
  if (copyState.kind === 'copied') {
    clearTimeout(copyState.timerId)
  }
  const seq = ++copySeq
  copyState = { kind: 'copying', seq }

  const showCopied = () => {
    if (copySeq !== seq) return
    if (copyStatus) copyStatus.textContent = 'Copied to clipboard'
    if (copyBtn) copyBtn.textContent = 'Copied!'
    const timerId = setTimeout(() => {
      if (copyState.kind !== 'copied' || copyState.seq !== seq) return
      resetCopyFeedback()
    }, 2000)
    copyState = { kind: 'copied', seq, timerId }
  }

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(WAGE_PROMPT).then(showCopied, () => {
      fallbackCopy()
      showCopied()
    })
  } else {
    fallbackCopy()
    showCopied()
  }
})

window.addEventListener('pagehide', () => {
  if (copyState.kind === 'copied') {
    clearTimeout(copyState.timerId)
    copyState = { kind: 'idle' }
  }
})

function fallbackCopy(): void {
  const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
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
