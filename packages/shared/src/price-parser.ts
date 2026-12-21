import type {
  BillingPeriod,
  CurrencyCode,
  ParsedPriceMatch,
  PriceParseOptions,
  PurchasePrice,
} from './types.ts'

// Quick ASCII/Unicode pre-filter to reject 99%+ of non-price text nodes in O(n) with zero regex work.
const CURRENCY_HINT_CHARS = new Set([
  '$',
  '€',
  '£',
  '¥',
  '￥',
  '₹',
  '₩',
  '₺',
  '฿',
  '₱',
  '₫',
  '₪',
  '₴',
  '₦',
])

const CODE_HINT_RE =
  /\b(?:USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|RMB|HKD|SGD|CHF|SEK|NOK|DKK|KRW|INR|BRL|MXN|PLN|TRY|THB|PHP|VND|IDR|MYR|TWD|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN|kr|zł|Rp|RM|Kč|Ft|lei|S\/)\b/i

export function mightContainPrice(text: string): boolean {
  if (text.length < 2) return false
  let hasDigit = false
  let hasSymbol = false
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 48 && code <= 57) {
      hasDigit = true
    } else if (CURRENCY_HINT_CHARS.has(text[i]!)) {
      hasSymbol = true
    }
    if (hasDigit && hasSymbol) return true
  }
  if (!hasDigit) return false
  return CODE_HINT_RE.test(text)
}

// Per-unit denominators (always skipped to prevent grid clutter: "$0.14/oz", "$2.50/lb", etc.)
const PER_UNIT_RE =
  /^\s*(?:\/|\bper\b)\s*(?:\d+(?:\.\d+)?\s*)?(?:fl\.?\s*oz|oz|ounces?|lb|lbs|pounds?|kg|kilograms?|g|grams?|mg|ml|l|liters?|litres?|gal|gallons?|qt|pt|count|ct|each|ea|unit|units|piece|pcs|pc|sheet|sheets|sq\.?\s*ft|sqft|ft|m2|m²|serving|servings|capsule|capsules|tablet|tablets|tab|tabs|pod|pods|wash|washes|load|loads|roll|rolls|pack|bag|bar|cup|bottle|can|diaper|wipe|wipes|item|items)\b/i

// Discount/savings prefixes and suffixes (not a payable Purchase Price)
const SAVINGS_PREFIX_RE =
  /(?:save|off|discount|coupon|credit|cashback|rebate|minus|you save|extra)\s*$/i
const SAVINGS_SUFFIX_RE = /^\s*(?:off\b|discount\b|back\b|cash\s*back\b|savings?\b)/i

// Recurring subscription period patterns
const BILLING_PERIOD_RULES: readonly (readonly [RegExp, BillingPeriod])[] = [
  [/^\s*(?:(?:\/|\bper\b)\s*(?:mo(?:nth)?|mth)\b|(?:\bbilled\b\s+)?\bmonthly\b)/i, 'month'],
  [/^\s*(?:(?:\/|\bper\b)\s*(?:yr|year|annum)\b|(?:\bbilled\b\s+)?\b(?:yearly|annually)\b)/i, 'year'],
  [/^\s*(?:(?:\/|\bper\b)\s*(?:wk|week)\b|(?:\bbilled\b\s+)?\bweekly\b)/i, 'week'],
  [/^\s*(?:(?:\/|\bper\b)\s*(?:qtr|quarter)\b|(?:\bbilled\b\s+)?\bquarterly\b)/i, 'quarter'],
  [/^\s*(?:(?:\/|\bper\b)\s*(?:day|d)\b|(?:\bbilled\b\s+)?\bdaily\b)/i, 'day'],
]

function resolvePrefixCurrency(token: string, opts: PriceParseOptions): CurrencyCode | null {
  const norm = token.trim().toUpperCase().replace(/\s+/g, '')
  switch (norm) {
    case '$':
      return opts.defaultDollarCurrency ?? 'USD'
    case 'US$':
    case 'USD':
    case 'USD$':
      return 'USD'
    case 'CA$':
    case 'C$':
    case 'CAD':
    case 'CAD$':
      return 'CAD'
    case 'A$':
    case 'AU$':
    case 'AUD':
    case 'AUD$':
      return 'AUD'
    case 'NZ$':
    case 'NZD':
      return 'NZD'
    case 'HK$':
    case 'HKD':
      return 'HKD'
    case 'S$':
    case 'SG$':
    case 'SGD':
      return 'SGD'
    case 'MX$':
    case 'MXN':
      return 'MXN'
    case 'NT$':
    case 'TWD':
      return 'TWD'
    case 'R$':
    case 'BRL':
      return 'BRL'
    case '€':
    case 'EUR':
      return 'EUR'
    case '£':
    case 'GBP':
      return 'GBP'
    case '¥':
    case '￥':
      return opts.defaultYenCurrency ?? 'JPY'
    case 'JP¥':
    case 'JPY':
      return 'JPY'
    case 'CN¥':
    case 'CNY':
    case 'RMB':
      return 'CNY'
    case '₹':
    case 'INR':
      return 'INR'
    case '₩':
    case 'KRW':
      return 'KRW'
    case 'CHF':
      return 'CHF'
    case 'SEK':
      return 'SEK'
    case 'NOK':
      return 'NOK'
    case 'DKK':
      return 'DKK'
    case 'KR':
      return opts.defaultKronaCurrency ?? 'SEK'
    case 'ZŁ':
    case 'PLN':
      return 'PLN'
    case '₺':
    case 'TRY':
      return 'TRY'
    case '฿':
    case 'THB':
      return 'THB'
    case '₱':
    case 'PHP':
      return 'PHP'
    case '₫':
    case 'VND':
      return 'VND'
    case 'RP':
    case 'IDR':
      return 'IDR'
    case 'RM':
    case 'MYR':
      return 'MYR'
    case 'ZAR':
      return 'ZAR'
    case '₪':
    case 'ILS':
      return 'ILS'
    case 'AED':
      return 'AED'
    case 'SAR':
      return 'SAR'
    case 'KČ':
    case 'CZK':
      return 'CZK'
    case 'FT':
    case 'HUF':
      return 'HUF'
    case 'LEI':
    case 'RON':
      return 'RON'
    case 'ARS':
      return 'ARS'
    case 'CLP':
      return 'CLP'
    case 'COP':
      return 'COP'
    case 'S/':
    case 'PEN':
      return 'PEN'
    case '₴':
    case 'UAH':
      return 'UAH'
    case 'EGP':
      return 'EGP'
    case '₦':
    case 'NGN':
      return 'NGN'
    default:
      return null
  }
}

/**
 * Parses localized numeric strings cleanly:
 * - US/UK: `1,299.99`, `29.99`, `1,200`
 * - EU: `1.299,99`, `29,99`, `1 299,00`, `1 299`
 */
export function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\u00A0\u202F\s]/g, '')
  if (!cleaned || !/^\d[\d.,]*$/.test(cleaned)) return null

  const lastDot = cleaned.lastIndexOf('.')
  const lastComma = cleaned.lastIndexOf(',')

  let normalized: string
  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      // European: 1.299,99
      normalized = cleaned.replace(/\./g, '').replace(',', '.')
    } else {
      // US/UK: 1,299.99
      normalized = cleaned.replace(/,/g, '')
    }
  } else if (lastComma !== -1) {
    const decimals = cleaned.length - lastComma - 1
    // Exactly 1 or 2 digits after single comma -> decimal separator (29,99 or 9,5)
    // 3 digits -> thousands separator (1,299)
    if (decimals <= 2 && cleaned.indexOf(',') === lastComma) {
      normalized = cleaned.replace(',', '.')
    } else {
      normalized = cleaned.replace(/,/g, '')
    }
  } else if (lastDot !== -1) {
    const decimals = cleaned.length - lastDot - 1
    // Multiple dots (1.234.567) or 3 digits after dot in European whole-number format (1.299)
    if (cleaned.indexOf('.') !== lastDot || decimals === 3) {
      normalized = cleaned.replace(/\./g, '')
    } else {
      normalized = cleaned
    }
  } else {
    normalized = cleaned
  }

  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

const PREFIX_TOKEN =
  '(?:US\\$|CA\\$|AU\\$|NZ\\$|HK\\$|SG\\$|MX\\$|NT\\$|CN¥|JP¥|R\\$|C\\$|A\\$|S\\$|S\\/|USD\\$?|CAD\\$?|AUD\\$?|NZD|EUR|GBP|JPY|CNY|RMB|HKD|SGD|CHF|SEK|NOK|DKK|KRW|INR|BRL|MXN|PLN|TRY|THB|PHP|VND|IDR|MYR|TWD|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN|Rp|RM|[€£¥￥₹₩₺฿₱₫₪₴₦$])'

const SUFFIX_TOKEN =
  '(?:USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|RMB|HKD|SGD|CHF|SEK|NOK|DKK|KRW|INR|BRL|MXN|PLN|TRY|THB|PHP|VND|IDR|MYR|TWD|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN|kr|zł|Kč|Ft|lei|[€£¥￥₹₩₺฿₱₫₪₴₦])'

const NUM_PATTERN = '\\d{1,3}(?:[.,\\s\\u00A0\\u202F]\\d{3})*(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?'

// Matches a single price token (prefix-currency or suffix-currency), optionally followed by a range separator + second price.
const PRICE_MATCH_RE = new RegExp(
  `(?:` +
    `(?<pre1>${PREFIX_TOKEN})[\\s\\u00A0]*(?<num1>${NUM_PATTERN})` +
    `|(?<num2>${NUM_PATTERN})[\\s\\u00A0]*(?<suf2>${SUFFIX_TOKEN})(?![A-Za-z])` +
  `)` +
  `(?:` +
    `[\\s\\u00A0]*(?:[-–—〜~]|\\bto\\b)[\\s\\u00A0]*` +
    `(?:` +
      `(?<preR>${PREFIX_TOKEN})?[\\s\\u00A0]*(?<numR1>${NUM_PATTERN})(?:[\\s\\u00A0]*(?<sufR>${SUFFIX_TOKEN})(?![A-Za-z]))?` +
    `)` +
  `)?`,
  'gu'
)

function extractBillingPeriod(tail: string): { period: BillingPeriod; length: number } | null {
  for (const [regex, period] of BILLING_PERIOD_RULES) {
    const m = regex.exec(tail)
    if (m) {
      return { period, length: m[0].length }
    }
  }
  return null
}

/**
 * Extracts all valid Purchase Prices (including ranges and recurring billing periods)
 * from a text string, skipping zero/Free, negative/savings, and per-unit prices.
 */
export function parsePurchasePricesInText(
  text: string,
  options: PriceParseOptions = {}
): ParsedPriceMatch[] {
  if (!mightContainPrice(text)) return []

  const results: ParsedPriceMatch[] = []
  PRICE_MATCH_RE.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = PRICE_MATCH_RE.exec(text)) !== null) {
    const groups = match.groups
    if (!groups) continue

    const start = match.index
    let end = start + match[0].length

    // Reject negative / minus-prefixed amounts (e.g. "-$20.00")
    const before = text.slice(Math.max(0, start - 20), start)
    if (/[−-]\s*$/.test(before)) continue
    // Reject savings / coupon amounts ("Save $10", "You save $5")
    if (SAVINGS_PREFIX_RE.test(before)) continue

    // Prevent matching inside an alphanumeric identifier (e.g. "FOO100USD" or "USD100X")
    if (start > 0 && /[A-Za-z0-9]/.test(text[start - 1]!)) continue

    const currencyToken = groups.pre1 ?? groups.suf2
    const amountRaw = groups.num1 ?? groups.num2
    if (!currencyToken || !amountRaw) continue

    const currency = resolvePrefixCurrency(currencyToken, options)
    if (!currency) continue

    const amount = parseLocalizedNumber(amountRaw)
    if (amount === null || amount <= 0) continue

    let maxAmount: number | undefined
    if (groups.numR1) {
      // Ensure range currency matches if specified on second bound
      if (groups.preR) {
        const rangeCurr = resolvePrefixCurrency(groups.preR, options)
        if (rangeCurr && rangeCurr !== currency) continue
      } else if (groups.sufR) {
        const rangeCurr = resolvePrefixCurrency(groups.sufR, options)
        if (rangeCurr && rangeCurr !== currency) continue
      }
      const parsedMax = parseLocalizedNumber(groups.numR1)
      if (parsedMax !== null && parsedMax > amount) {
        maxAmount = parsedMax
      }
    }

    const tail = text.slice(end, end + 32)
    // Skip per-unit prices ("$0.14/oz", "$2.50 / lb", "$0.05/count")
    if (PER_UNIT_RE.test(tail)) continue
    // Skip discount suffix ("$15 off", "$10 cash back")
    if (SAVINGS_SUFFIX_RE.test(tail)) continue

    const billing = extractBillingPeriod(tail)
    let billingPeriod: BillingPeriod | undefined
    if (billing) {
      billingPeriod = billing.period
      end += billing.length
      PRICE_MATCH_RE.lastIndex = Math.max(PRICE_MATCH_RE.lastIndex, end)
    }

    const price: PurchasePrice = {
      amount,
      currency,
      ...(maxAmount !== undefined ? { maxAmount } : {}),
      ...(billingPeriod !== undefined ? { billingPeriod } : {}),
    }

    results.push({
      price,
      start,
      end,
      raw: text.slice(start, end),
    })
  }

  return results
}

/**
 * Parses a standalone price element string (e.g. "$29.99", "$15/mo", "$20 – $50").
 * Returns null if the string is not a valid payable Purchase Price.
 */
export function parsePurchasePrice(
  text: string,
  options: PriceParseOptions = {}
): PurchasePrice | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 96) return null
  if (/\bfree\b/i.test(trimmed) && !/\bfree\s+shipping\b/i.test(trimmed)) return null

  const matches = parsePurchasePricesInText(trimmed, options)
  if (matches.length !== 1) return null
  return matches[0]!.price
}
