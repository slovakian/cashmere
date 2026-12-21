import { isDollarCurrency, isKronaCurrency, isYenCurrency } from './currencies.ts'
import { areEquivalentCurrencyPrices } from './dual-currency.ts'
import type {
  BillingPeriod,
  CurrencyCode,
  ParsedPriceMatch,
  ParsedPriceResult,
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
  '円',
  '원',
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
  /(?:(?:you\s+)?save(?:\s+(?:up\s+to|an?\s+extra|over|at\s+least))?|off|discount(?:\s+of)?|coupon(?:\s+for)?|credit(?:\s+of)?|cash\s*back|rebate(?:\s+of)?|minus|extra|savings?(?:\s+of)?)\s*:?\s*$/i
const SAVINGS_SUFFIX_RE = /^\s*(?:off\b|discount\b|back\b|cash\s*back\b|savings?\b)/i

// Approximate / converted secondary currency cues across common marketplace languages
const APPROX_PREFIX_RE =
  /(?:(?:^|[\s(\[/|·•–—-])(?:approximately|approx\.?|about|around|est\.?|estimated|circa|ca\.?|ungefähr|environ|env\.?|aprox\.?|約|약|约)|[≈~])\s*:?\s*$/i

// Connector text allowed between two equivalent currencies in a single element:
// e.g. "US $77.01 (approx. JPY 12,459)", "€49.99 / $54.30", "£35 (~¥6,800)"
const DUAL_CONNECTOR_RE =
  /^[\s\u00A0()\[\]\/|·•,:=≈~–—-]*(?:(?:approximately|approx\.?|about|around|est\.?|estimated|circa|ca\.?|ungefähr|environ|env\.?|aprox\.?|約|약|约)[\s\u00A0.:=≈~-]*)?$/i

// Words before spaced "C $" that mean a label ("Plan C $29", "Option C $19") rather than Canadian Dollars
const SPACED_C_LABEL_RE =
  /(?:plan|option|tier|size|grade|class|type|model|series|vitamin|category|group|section|part|level|track|pack|bundle|version|usb)\s*$/i

export function isSavingsPrefix(text: string): boolean {
  return SAVINGS_PREFIX_RE.test(text)
}

export function isSavingsSuffix(text: string): boolean {
  return SAVINGS_SUFFIX_RE.test(text)
}

export function isPerUnitSuffix(text: string): boolean {
  return PER_UNIT_RE.test(text)
}

export function isApproxConversionHint(text: string): boolean {
  return APPROX_PREFIX_RE.test(text)
}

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
      return opts.defaultDollarCurrency && isDollarCurrency(opts.defaultDollarCurrency)
        ? opts.defaultDollarCurrency
        : 'USD'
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
    case 'NZD$':
      return 'NZD'
    case 'HK$':
    case 'HKD':
    case 'HKD$':
      return 'HKD'
    case 'S$':
    case 'SG$':
    case 'SGD':
    case 'SGD$':
      return 'SGD'
    case 'MX$':
    case 'MXN':
    case 'MXN$':
      return 'MXN'
    case 'NT$':
    case 'TWD':
    case 'TWD$':
      return 'TWD'
    case 'R$':
    case 'BRL':
    case 'BRLR$':
      return 'BRL'
    case '€':
    case 'EUR':
    case 'EUR€':
      return 'EUR'
    case '£':
    case 'GBP':
    case 'GBP£':
      return 'GBP'
    case '¥':
    case '￥':
      return opts.defaultYenCurrency && isYenCurrency(opts.defaultYenCurrency)
        ? opts.defaultYenCurrency
        : 'JPY'
    case 'JP¥':
    case 'JP￥':
    case 'JPY':
    case 'JPY¥':
    case 'JPY￥':
    case '円':
      return 'JPY'
    case 'CN¥':
    case 'CN￥':
    case 'CNY':
    case 'CNY¥':
    case 'CNY￥':
    case 'RMB':
      return 'CNY'
    case '₹':
    case 'INR':
    case 'INR₹':
      return 'INR'
    case '₩':
    case 'KRW':
    case 'KRW₩':
    case '원':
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
      return opts.defaultKronaCurrency && isKronaCurrency(opts.defaultKronaCurrency)
        ? opts.defaultKronaCurrency
        : 'SEK'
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

// Supports both tight ("US$77.01") and marketplace-spaced ("US $77.01", "AU $89.00", "C $45.00", "EUR €29.99") prefixes.
const PREFIX_TOKEN =
  '(?:' +
  '(?:US|CA|AU|NZ|HK|SG|MX|NT)[ \\u00A0]*\\$' +
  '|(?:CN|JP)[ \\u00A0]*[¥￥]' +
  '|(?:USD|CAD|AUD|NZD|HKD|SGD|MXN|TWD)(?:[ \\u00A0]*\\$)?' +
  '|EUR(?:[ \\u00A0]*€)?|GBP(?:[ \\u00A0]*£)?|JPY(?:[ \\u00A0]*[¥￥])?|CNY(?:[ \\u00A0]*[¥￥])?|KRW(?:[ \\u00A0]*₩)?|INR(?:[ \\u00A0]*₹)?' +
  '|BRL(?:[ \\u00A0]*R\\$)?' +
  '|(?<![A-Za-z0-9-])C[ \\u00A0]+\\$' +
  '|R\\$|C\\$|A\\$|S\\$|S\\/' +
  '|RMB|CHF|SEK|NOK|DKK|PLN|TRY|THB|PHP|VND|IDR|MYR|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN' +
  '|Rp|RM|[€£¥￥₹₩₺฿₱₫₪₴₦$]' +
  ')'

const SUFFIX_TOKEN =
  '(?:USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|RMB|HKD|SGD|CHF|SEK|NOK|DKK|KRW|INR|BRL|MXN|PLN|TRY|THB|PHP|VND|IDR|MYR|TWD|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN|kr|zł|Kč|Ft|lei|[€£¥￥₹₩₺฿₱₫₪₴₦円원])'

const NUM_PATTERN = '\\d{1,3}(?:[.,\\s\\u00A0\\u202F]\\d{3})*(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?'

// Matches a single price token (prefix-currency or suffix-currency), optionally followed by a range separator + second price.
const PRICE_MATCH_RE = new RegExp(
  `(?<first>` +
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
    const before = text.slice(Math.max(0, start - 28), start)
    if (/[−-]\s*$/.test(before)) continue
    // Reject savings / coupon amounts ("Save $10", "Save US $222.99", "You save $5")
    if (SAVINGS_PREFIX_RE.test(before)) continue

    // Prevent matching inside an alphanumeric identifier (e.g. "FOO100USD" or "USD100X")
    if (start > 0 && /[A-Za-z0-9]/.test(text[start - 1]!)) continue

    const currencyToken = groups.pre1 ?? groups.suf2
    const amountRaw = groups.num1 ?? groups.num2
    if (!currencyToken || !amountRaw) continue

    // Guard spaced "C $" against labels like "Plan C $29" / "Option C $19" -> treat as bare "$"
    let resolvedToken = currencyToken
    if (/^C[ \u00A0]+\$$/.test(currencyToken) && SPACED_C_LABEL_RE.test(before)) {
      resolvedToken = '$'
    }

    const currency = resolvePrefixCurrency(resolvedToken, options)
    if (!currency) continue

    const amount = parseLocalizedNumber(amountRaw)
    if (amount === null || amount <= 0) continue

    let maxAmount: number | undefined
    if (groups.numR1) {
      let rangeValid = true
      // Ensure range currency matches if specified on second bound; if different currency
      // (e.g. "US $77.01 ~ JPY 12,459"), rewind so the second currency parses separately!
      if (groups.preR) {
        const rangeCurr = resolvePrefixCurrency(groups.preR, options)
        if (rangeCurr && rangeCurr !== currency) rangeValid = false
      } else if (groups.sufR) {
        const rangeCurr = resolvePrefixCurrency(groups.sufR, options)
        if (rangeCurr && rangeCurr !== currency) rangeValid = false
      }
      const parsedMax = rangeValid ? parseLocalizedNumber(groups.numR1) : null
      if (rangeValid && parsedMax !== null && parsedMax > amount) {
        maxAmount = parsedMax
      } else if (groups.first) {
        end = start + groups.first.length
        PRICE_MATCH_RE.lastIndex = end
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
 * Parses a standalone price element string, supporting both single prices
 * (`"$29.99"`, `"US $77.01"`, `"$15/mo"`, `"$20 – $50"`) and single-element
 * dual-currency equivalents (`"US $77.01 (approx. JPY 12,459)"`, `"€49.99 (≈ $54.30)"`).
 */
export function parsePurchasePriceWithAlternative(
  text: string,
  options: PriceParseOptions = {}
): ParsedPriceResult | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 120) return null
  if (/\bfree\b/i.test(trimmed) && !/\bfree\s+shipping\b/i.test(trimmed)) return null

  const matches = parsePurchasePricesInText(trimmed, options)
  if (matches.length === 1) {
    const m = matches[0]!
    const prefix = m.start > 0 ? trimmed.slice(0, m.start) : ''
    const isApproxHint =
      (prefix.length > 0 && isApproxConversionHint(prefix)) ||
      (trimmed.startsWith('(') && trimmed.endsWith(')'))
    return { price: m.price, isApproxHint }
  }

  if (matches.length === 2) {
    const first = matches[0]!
    const second = matches[1]!
    if (first.price.currency === second.price.currency) return null

    const between = trimmed.slice(first.end, second.start)
    if (!DUAL_CONNECTOR_RE.test(between)) return null

    const prefixFirst = first.start > 0 ? trimmed.slice(0, first.start) : ''
    const firstApprox = prefixFirst.length > 0 && isApproxConversionHint(prefixFirst)
    const secondApprox =
      isApproxConversionHint(between) || between.includes('(') || between.includes('[')

    if (!areEquivalentCurrencyPrices(first.price, second.price, firstApprox || secondApprox)) {
      return null
    }

    if (firstApprox && !secondApprox) {
      return {
        price: second.price,
        alternativePrice: first.price,
        isApproxHint: false,
      }
    }

    return {
      price: first.price,
      alternativePrice: second.price,
      isApproxHint: false,
    }
  }

  return null
}

/**
 * Parses a standalone price element string (e.g. "$29.99", "$15/mo", "$20 – $50").
 * Returns null if the string is not a valid payable Purchase Price.
 */
export function parsePurchasePrice(
  text: string,
  options: PriceParseOptions = {}
): PurchasePrice | null {
  return parsePurchasePriceWithAlternative(text, options)?.price ?? null
}
