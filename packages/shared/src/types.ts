export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'NZD'
  | 'JPY'
  | 'CNY'
  | 'HKD'
  | 'SGD'
  | 'CHF'
  | 'SEK'
  | 'NOK'
  | 'DKK'
  | 'KRW'
  | 'INR'
  | 'BRL'
  | 'MXN'
  | 'PLN'
  | 'TRY'
  | 'THB'
  | 'PHP'
  | 'VND'
  | 'IDR'
  | 'MYR'
  | 'TWD'
  | 'ZAR'
  | 'ILS'
  | 'AED'
  | 'SAR'
  | 'CZK'
  | 'HUF'
  | 'RON'
  | 'ARS'
  | 'CLP'
  | 'COP'
  | 'PEN'
  | 'UAH'
  | 'EGP'
  | 'NGN'

export interface CurrencyInfo {
  readonly code: CurrencyCode
  readonly symbol: string
  readonly name: string
  /** Units of this currency per 1 USD (offline pivot rate). */
  readonly perUsd: number
}

export type BillingPeriod = 'day' | 'week' | 'month' | 'quarter' | 'year'

/**
 * A monetary amount representing an item, service, or subscription a user can buy.
 */
export interface PurchasePrice {
  readonly amount: number
  readonly maxAmount?: number
  readonly currency: CurrencyCode
  readonly billingPeriod?: BillingPeriod
}

/**
 * The approximate work duration required to afford a Purchase Price
 * at the user's Effective Wage.
 */
export interface TimeCost {
  readonly minutes: number
  readonly maxMinutes?: number
  readonly billingPeriod?: BillingPeriod
  readonly formatted: string
}

export type DisplayMode = 'inline' | 'floating' | 'replace' | 'hover'

/**
 * How Cashmere handles a Purchase Price when inline placement isn't possible
 * (cramped container, author ::after, already-painted layout) or when a floating
 * badge would cover surrounding text or UI.
 */
export type TightSpaceBehavior = 'hover' | 'floating' | 'hide'

export type VisualStyle = 'subtle' | 'pill'

export type TimeFormat = 'hours_minutes' | 'decimal_hours'

export type SiteOverrideValue = 'auto' | 'force_on' | 'force_off'

export interface CashmereSettings {
  /** User's after-tax, all-in hourly Effective Wage, or null until configured. */
  readonly effectiveWage: number | null
  readonly homeCurrency: CurrencyCode
  readonly enabled: boolean
  readonly displayMode: DisplayMode
  readonly tightSpaceBehavior: TightSpaceBehavior
  readonly visualStyle: VisualStyle
  readonly timeFormat: TimeFormat
  readonly useWorkdays: boolean
  readonly hoursPerWorkday: number
  readonly showUnderOneMinute: boolean
  readonly minMinutesThreshold: number
  readonly convertForeignCurrencies: boolean
  readonly siteOverrides: Readonly<Record<string, Exclude<SiteOverrideValue, 'auto'>>>
  /** Monotonic revision counter for conflict-free storage sync convergence. */
  readonly revision: number
}

export type DollarCurrencyCode =
  | 'USD'
  | 'CAD'
  | 'AUD'
  | 'NZD'
  | 'HKD'
  | 'SGD'
  | 'MXN'
  | 'TWD'
  | 'ARS'
  | 'CLP'
  | 'COP'

export type YenCurrencyCode = 'JPY' | 'CNY'

export type KronaCurrencyCode = 'SEK' | 'NOK' | 'DKK'

export interface PageExchangeRates {
  /** Direct observed conversion rate: key `${from}->${to}` => units of `to` per 1 unit of `from`. */
  readonly direct: ReadonlyMap<string, number>
  /** Calibrated perUsd overrides for currencies paired directly with USD on this page. */
  readonly perUsd: ReadonlyMap<CurrencyCode, number>
}

export interface PriceParseOptions {
  /** Currency assumed for bare "$" when page context suggests non-USD (e.g. CAD, AUD). */
  readonly defaultDollarCurrency?: DollarCurrencyCode
  /** Currency assumed for bare "kr" (defaults to SEK). */
  readonly defaultKronaCurrency?: KronaCurrencyCode
  /** Currency assumed for bare "¥" (defaults to JPY). */
  readonly defaultYenCurrency?: YenCurrencyCode
}

export interface ParsedPriceMatch {
  readonly price: PurchasePrice
  readonly start: number
  readonly end: number
  readonly raw: string
}

export interface ParsedPriceResult {
  readonly price: PurchasePrice
  readonly alternativePrice?: PurchasePrice
  readonly isApproxHint: boolean
  /** True when non-trivial non-price text also lives in the same element (e.g. "Pay in 4 payments of $72.25"). */
  readonly hasSurroundingText?: boolean
}
