import type {
  CurrencyCode,
  CurrencyInfo,
  DollarCurrencyCode,
  KronaCurrencyCode,
  PageExchangeRates,
  PriceParseOptions,
  YenCurrencyCode,
} from './types.ts'

/**
 * Static offline USD-pivot exchange rate table (ADR 0002).
 * Rates represent approximate currency units per 1 USD.
 * Zero network calls, updated with releases.
 */
export const CURRENCY_TABLE: Readonly<Record<CurrencyCode, CurrencyInfo>> = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', perUsd: 1 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', perUsd: 0.92 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', perUsd: 0.79 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', perUsd: 1.38 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', perUsd: 1.54 },
  NZD: { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', perUsd: 1.68 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', perUsd: 152 },
  CNY: { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', perUsd: 7.25 },
  HKD: { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', perUsd: 7.78 },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', perUsd: 1.34 },
  CHF: { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', perUsd: 0.88 },
  SEK: { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', perUsd: 10.7 },
  NOK: { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', perUsd: 10.9 },
  DKK: { code: 'DKK', symbol: 'kr', name: 'Danish Krone', perUsd: 6.86 },
  KRW: { code: 'KRW', symbol: '₩', name: 'South Korean Won', perUsd: 1380 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', perUsd: 84.5 },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', perUsd: 5.75 },
  MXN: { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', perUsd: 19.8 },
  PLN: { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', perUsd: 3.98 },
  TRY: { code: 'TRY', symbol: '₺', name: 'Turkish Lira', perUsd: 34.5 },
  THB: { code: 'THB', symbol: '฿', name: 'Thai Baht', perUsd: 34.2 },
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', perUsd: 58.2 },
  VND: { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', perUsd: 25300 },
  IDR: { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', perUsd: 15800 },
  MYR: { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', perUsd: 4.42 },
  TWD: { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', perUsd: 32.3 },
  ZAR: { code: 'ZAR', symbol: 'R', name: 'South African Rand', perUsd: 18.1 },
  ILS: { code: 'ILS', symbol: '₪', name: 'Israeli Shekel', perUsd: 3.72 },
  AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham', perUsd: 3.67 },
  SAR: { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', perUsd: 3.75 },
  CZK: { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', perUsd: 23.4 },
  HUF: { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', perUsd: 376 },
  RON: { code: 'RON', symbol: 'lei', name: 'Romanian Leu', perUsd: 4.58 },
  ARS: { code: 'ARS', symbol: 'ARS', name: 'Argentine Peso', perUsd: 1010 },
  CLP: { code: 'CLP', symbol: 'CLP', name: 'Chilean Peso', perUsd: 960 },
  COP: { code: 'COP', symbol: 'COP', name: 'Colombian Peso', perUsd: 4320 },
  PEN: { code: 'PEN', symbol: 'S/', name: 'Peruvian Sol', perUsd: 3.76 },
  UAH: { code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia', perUsd: 41.4 },
  EGP: { code: 'EGP', symbol: 'EGP', name: 'Egyptian Pound', perUsd: 49.2 },
  NGN: { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', perUsd: 1620 },
}

export const SUPPORTED_CURRENCIES: readonly CurrencyInfo[] = Object.values(CURRENCY_TABLE)

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCY_TABLE, code)
}

export function getCurrencyInfo(code: string): CurrencyInfo | undefined {
  return isSupportedCurrency(code) ? CURRENCY_TABLE[code] : undefined
}

export const DOLLAR_CURRENCIES: ReadonlySet<DollarCurrencyCode> = new Set<DollarCurrencyCode>([
  'USD',
  'CAD',
  'AUD',
  'NZD',
  'HKD',
  'SGD',
  'MXN',
  'TWD',
  'ARS',
  'CLP',
  'COP',
])

export const YEN_CURRENCIES: ReadonlySet<YenCurrencyCode> = new Set<YenCurrencyCode>(['JPY', 'CNY'])

export const KRONA_CURRENCIES: ReadonlySet<KronaCurrencyCode> = new Set<KronaCurrencyCode>([
  'SEK',
  'NOK',
  'DKK',
])

export function isDollarCurrency(code: string): code is DollarCurrencyCode {
  return DOLLAR_CURRENCIES.has(code as DollarCurrencyCode)
}

export function isYenCurrency(code: string): code is YenCurrencyCode {
  return YEN_CURRENCIES.has(code as YenCurrencyCode)
}

export function isKronaCurrency(code: string): code is KronaCurrencyCode {
  return KRONA_CURRENCIES.has(code as KronaCurrencyCode)
}

/**
 * Converts a non-negative monetary amount from one currency to another.
 * Uses page-calibrated live exchange rates when available from dual-currency
 * equivalence pairs on the same page, falling back to the bundled USD-pivot table.
 */
export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  pageRates?: PageExchangeRates
): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null
  if (!isSupportedCurrency(from) || !isSupportedCurrency(to)) return null
  if (from === to) return amount

  let result: number
  if (pageRates) {
    const direct = pageRates.direct.get(`${from}->${to}`)
    if (direct !== undefined && Number.isFinite(direct) && direct > 0) {
      result = amount * direct
      return Number.isFinite(result) ? result : null
    }
    const rawFrom = pageRates.perUsd.get(from)
    const rawTo = pageRates.perUsd.get(to)
    const fromRate =
      rawFrom !== undefined && Number.isFinite(rawFrom) && rawFrom > 0
        ? rawFrom
        : CURRENCY_TABLE[from].perUsd
    const toRate =
      rawTo !== undefined && Number.isFinite(rawTo) && rawTo > 0
        ? rawTo
        : CURRENCY_TABLE[to].perUsd
    result = (amount / fromRate) * toRate
    return Number.isFinite(result) ? result : null
  }

  const fromRate = CURRENCY_TABLE[from].perUsd
  const toRate = CURRENCY_TABLE[to].perUsd
  result = (amount / fromRate) * toRate
  return Number.isFinite(result) ? result : null
}

/**
 * Maps common ccTLDs to a default "$" currency hint when a site displays bare "$".
 */
export function inferDollarCurrencyFromHostname(hostname: string): DollarCurrencyCode {
  const lower = hostname.trim().toLowerCase().replace(/\.+$/, '')
  if (lower.endsWith('.ca')) return 'CAD'
  if (lower.endsWith('.com.au') || lower.endsWith('.au')) return 'AUD'
  if (lower.endsWith('.co.nz') || lower.endsWith('.nz')) return 'NZD'
  if (lower.endsWith('.sg') || lower.endsWith('.com.sg')) return 'SGD'
  if (lower.endsWith('.hk') || lower.endsWith('.com.hk')) return 'HKD'
  if (lower.endsWith('.com.mx') || lower.endsWith('.mx')) return 'MXN'
  if (lower.endsWith('.tw') || lower.endsWith('.com.tw')) return 'TWD'
  if (lower.endsWith('.com.ar') || lower.endsWith('.ar')) return 'ARS'
  if (lower.endsWith('.cl')) return 'CLP'
  if (lower.endsWith('.com.co') || lower.endsWith('.co')) return 'COP'
  return 'USD'
}

export function inferYenCurrencyFromHostname(hostname: string): YenCurrencyCode {
  const lower = hostname.trim().toLowerCase().replace(/\.+$/, '')
  if (lower.endsWith('.cn') || lower.endsWith('.com.cn')) return 'CNY'
  return 'JPY'
}

export function inferKronaCurrencyFromHostname(hostname: string): KronaCurrencyCode {
  const lower = hostname.trim().toLowerCase().replace(/\.+$/, '')
  if (lower.endsWith('.no')) return 'NOK'
  if (lower.endsWith('.dk')) return 'DKK'
  return 'SEK'
}

/**
 * Safely maps a page-level currency hint (e.g. from JSON-LD / OpenGraph priceCurrency)
 * to symbol-family-specific PriceParseOptions.
 *
 * Crucially, a non-dollar page currency like "JPY" or "EUR" NEVER poisons bare "$":
 * bare "$" always stays within DOLLAR_CURRENCIES (falling back to hostname TLD / USD).
 */
export function resolvePageCurrencyHints(
  pageCurrency: CurrencyCode | null,
  hostname: string
): PriceParseOptions {
  return {
    defaultDollarCurrency:
      pageCurrency && isDollarCurrency(pageCurrency)
        ? pageCurrency
        : inferDollarCurrencyFromHostname(hostname),
    defaultYenCurrency:
      pageCurrency && isYenCurrency(pageCurrency)
        ? pageCurrency
        : inferYenCurrencyFromHostname(hostname),
    defaultKronaCurrency:
      pageCurrency && isKronaCurrency(pageCurrency)
        ? pageCurrency
        : inferKronaCurrencyFromHostname(hostname),
  }
}
