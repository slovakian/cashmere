import { convertCurrency } from './currencies.ts'
import type {
  BillingPeriod,
  CashmereSettings,
  DisplayMode,
  PageExchangeRates,
  PurchasePrice,
  TimeCost,
  VisualStyle,
} from './types.ts'

const PERIOD_SUFFIX: Readonly<Record<BillingPeriod, string>> = {
  day: '/day',
  week: '/wk',
  month: '/mo',
  quarter: '/qtr',
  year: '/yr',
}

function formatNumberTrimmed(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals)
  if (!fixed.includes('.')) return fixed
  return fixed.replace(/\.?0+$/, '')
}

function formatSingleDuration(minutes: number, settings: CashmereSettings): string {
  if (minutes < 1) {
    return '<1m'
  }

  const hours = minutes / 60

  if (settings.useWorkdays && settings.hoursPerWorkday > 0 && hours >= settings.hoursPerWorkday) {
    const workdays = hours / settings.hoursPerWorkday
    if (settings.timeFormat === 'decimal_hours') {
      const rounded = Math.round(workdays * 10) / 10
      const label = rounded === 1 ? 'workday' : 'workdays'
      return `${formatNumberTrimmed(rounded, 1)} ${label}`
    }

    let wholeDays = Math.floor(hours / settings.hoursPerWorkday)
    let remHours = Math.round(hours - wholeDays * settings.hoursPerWorkday)
    if (remHours >= settings.hoursPerWorkday) {
      wholeDays += 1
      remHours = 0
    }
    if (wholeDays >= 10) {
      const roundedDays = Math.max(10, Math.round(workdays))
      return `${roundedDays} workdays`
    }
    const dayLabel = wholeDays === 1 ? 'workday' : 'workdays'
    if (remHours > 0) {
      return `${wholeDays} ${dayLabel} ${remHours}h`
    }
    return `${wholeDays} ${dayLabel}`
  }

  if (settings.timeFormat === 'decimal_hours') {
    if (hours < 1) {
      const rounded = Math.round(hours * 100) / 100
      return `${formatNumberTrimmed(rounded, 2)}h`
    }
    const rounded = Math.round(hours * 10) / 10
    return `${formatNumberTrimmed(rounded, 1)}h`
  }

  // Default: Hours & minutes
  const totalMinutes = Math.round(minutes)
  if (totalMinutes < 60) {
    return `${totalMinutes}m`
  }
  // Keep very large durations clean and compact (e.g. "48h", "120h")
  if (totalMinutes >= 24 * 60) {
    const wholeHours = Math.round(totalMinutes / 60)
    return `${wholeHours.toLocaleString('en-US')}h`
  }
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

function toMinutes(
  amount: number,
  currency: PurchasePrice['currency'],
  settings: CashmereSettings,
  pageRates?: PageExchangeRates
): number | null {
  if (
    settings.effectiveWage === null ||
    !Number.isFinite(settings.effectiveWage) ||
    settings.effectiveWage <= 0
  ) {
    return null
  }
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (currency !== settings.homeCurrency && !settings.convertForeignCurrencies) {
    return null
  }
  const converted = convertCurrency(amount, currency, settings.homeCurrency, pageRates)
  if (converted === null || converted <= 0) return null
  const minutes = (converted / settings.effectiveWage) * 60
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null
}

/**
 * Calculates and formats the Time Cost for a Purchase Price using the user's Effective Wage.
 * Returns null if the price is below threshold, non-positive, foreign conversion is off,
 * or Effective Wage is not yet configured.
 */
export function calculateTimeCost(
  price: PurchasePrice,
  settings: CashmereSettings,
  pageRates?: PageExchangeRates
): TimeCost | null {
  const minMinutes = toMinutes(price.amount, price.currency, settings, pageRates)
  if (minMinutes === null) return null

  const effectiveThreshold = settings.showUnderOneMinute
    ? Math.min(settings.minMinutesThreshold, 0)
    : Math.max(settings.minMinutesThreshold, 1)

  const suffix = price.billingPeriod ? PERIOD_SUFFIX[price.billingPeriod] : ''

  if (price.maxAmount !== undefined && price.maxAmount > price.amount) {
    const maxMinutes = toMinutes(price.maxAmount, price.currency, settings, pageRates)
    if (maxMinutes === null) return null
    if (maxMinutes < effectiveThreshold) return null

    const minFormatted = formatSingleDuration(minMinutes, settings)
    const maxFormatted = formatSingleDuration(maxMinutes, settings)
    const core =
      minFormatted === maxFormatted ? minFormatted : `${minFormatted}–${maxFormatted}`

    return {
      minutes: minMinutes,
      maxMinutes,
      billingPeriod: price.billingPeriod,
      formatted: `${core}${suffix}`,
    }
  }

  if (minMinutes < effectiveThreshold) return null

  const core = formatSingleDuration(minMinutes, settings)
  return {
    minutes: minMinutes,
    billingPeriod: price.billingPeriod,
    formatted: `${core}${suffix}`,
  }
}

/**
 * Formats the display string for a Cost Annotation based on display mode and visual style.
 * Inline subtle style uses parentheses: `(1h 32m)`; pill, floating, replace, and hover
 * show the clean duration directly: `1h 32m`.
 */
export function formatCostAnnotation(
  timeCost: TimeCost,
  displayMode: DisplayMode,
  visualStyle: VisualStyle
): string {
  if (displayMode === 'inline' && visualStyle === 'subtle') {
    return `(${timeCost.formatted})`
  }
  return timeCost.formatted
}
