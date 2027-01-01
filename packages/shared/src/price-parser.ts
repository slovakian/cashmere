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
  '＄',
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
  /(?<![A-Za-z])(?:USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|RMB|HKD|SGD|CHF|SEK|NOK|DKK|KRW|INR|BRL|MXN|PLN|TRY|THB|PHP|VND|IDR|MYR|TWD|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN|kr|Kr|KR|Rs\.?|zł|Zł|Rp|RM|Kč|Ft|lei|S\/)(?![A-Za-z])/

/**
 * Ultra-fast zero-allocation check for whether a text node contains ANY currency symbol
 * or currency code hint (even without a digit — used to seed split-span DOM prices like
 * `<span>$</span><span>29</span><sup>99</sup>`).
 */
export function mightContainCurrencyHint(text: string): boolean {
  const len = text.length
  if (len === 0) return false
  let hasLetter = false
  for (let i = 0; i < len; i++) {
    const ch = text[i]!
    if (CURRENCY_HINT_CHARS.has(ch)) return true
    const code = text.charCodeAt(i)
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code > 127) {
      hasLetter = true
    }
  }
  if (!hasLetter || len < 2) return false
  return CODE_HINT_RE.test(text)
}

export function mightContainPrice(text: string): boolean {
  const len = text.length
  if (len < 2) return false
  let hasDigit = false
  let hasSymbol = false
  for (let i = 0; i < len; i++) {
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
const SAVINGS_SUFFIX_RE =
  /^\s*(?:off\b|discount\b|back\b|cash\s*back\b|savings?\b|credit\b|rebate\b|reward\b)/i

// Abbreviated macro/salary/valuation suffixes ("$10M", "$2.5B", "$150k", "$5 million") — never misparse "$10M" as "$10"
const MAGNITUDE_SUFFIX_RE =
  /^(?:[kKmMbBtT](?![A-Za-z])|\s*(?:thousand|million|billion|trillion)\b)/

// Shipping-threshold & spend-more promo text (not a product Purchase Price)
const PROMO_THRESHOLD_RE =
  /\b(?:(?:free|complimentary)\s+(?:shipping|delivery|returns?)\s+(?:on\s+orders?\s+)?(?:over|above|from|at|when|with)|spend\s+.{0,24}\s+(?:more|for\s+free|to\s+(?:get|unlock|qualify))|orders?\s+(?:over|above|of)\s+.{0,16}(?:ship\s+free|free)|min(?:imum)?\s+(?:order|spend|purchase)\b)/i

// Benign "free ..." perks next to a real price ("$29.99 · Free delivery", "$15/mo Free trial")
const BENIGN_FREE_PERK_RE =
  /\bfree\s+(?:shipping|delivery|returns?|pickup|trial|exchange|installation|setup|cancellation)\b/i

// Short non-prose suffixes commonly attached inside a dedicated price element:
// punctuation/brackets/footnotes, tax/VAT notes, billing qualifiers, benign free perks,
// per-seat/user SaaS qualifiers, discount tags, or brief qualifiers like "total" / "each".
const ALLOWED_TRAILING_PRICE_SUFFIX_RE =
  /^(?:[\s.,;:!?*†‡°)\]}–—\-/|·•+]*|(?:[\s·•/|,+(\[-]*(?:(?:free\s+(?:shipping|delivery|returns?|pickup|trial|exchange|installation|setup|cancellation))|(?:(?:plus|\+|excl?\.?|incl?\.?|inc\.?|with|w\/|inkl\.?|zzgl\.?)?\s*(?:tax(?:es)?|vat|gst|hst|iva|tva|mwst\.?|ttc|ht|shipping|delivery|handling|fees?|duties?)(?:\s+(?:incl(?:uded)?\.?|excl(?:uded)?\.?))?)|(?:税込(?:み)?|税抜(?:き)?|送料無料|含税|不含税|부가세)|(?:(?:per|\/)\s*(?:user|seat|member|license|device|agent|editor|host|month|year|week|day|mo|yr|wk))|(?:billed\s+(?:monthly|yearly|annually|quarterly|weekly))|(?:each|ea\.?|total|only|approx\.?|est\.?|estimated|starting|and\s+up|or\s+less|or\s+more|min\.?|max\.?|net|gross|usd|eur|gbp|cad|aud|nzd|jpy|cny|chf|sek|nok|dkk|krw|inr|brl|mxn|sgd|hkd|twd|pln|try|thb|php|vnd|idr|myr|zar|ils|aed|sar|czk|huf|ron|ars|clp|cop|pen|uah|egp|ngn)|(?:[\d.]+%\s*off))[\s.,;:!?*†‡°)\]}–—\-/|·•]*)+)$/i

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
  const norm = token.trim().replace(/＄/g, '$').toUpperCase().replace(/\s+/g, '')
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
    case 'RS':
    case 'RS.':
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
 * - US/UK: `1,299.99`, `29.99`, `1,200`, `0.999`
 * - EU: `1.299,99`, `29,99`, `1 299,00`, `1 299`, `0,500`
 * - Swiss: `1'299.00`, `1’299.90`
 * - Indian: `1,25,000`, `12,50,000.50`
 */
export function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\u00A0\u202F\s'’]/g, '')
  if (!cleaned || !/^\d[\d.,]*\d$|^\d$/.test(cleaned) || /[.,]{2}/.test(cleaned)) return null

  const lastDot = cleaned.lastIndexOf('.')
  const lastComma = cleaned.lastIndexOf(',')

  let normalized: string
  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      // European: 1.299,99 — dot-separated integer groups must be 3 digits; only one comma
      if (cleaned.indexOf(',') !== lastComma) return null
      const intPart = cleaned.slice(0, lastComma)
      if (!/^\d{1,3}(?:\.\d{3})+$/.test(intPart)) return null
      normalized = `${intPart.replace(/\./g, '')}.${cleaned.slice(lastComma + 1)}`
    } else {
      // US/UK/Indian: 1,299.99 or 1,25,000.50 — only one dot; valid 3-digit or Indian 2-3 grouping
      if (cleaned.indexOf('.') !== lastDot) return null
      const intPart = cleaned.slice(0, lastDot)
      if (
        !/^\d{1,3}(?:,\d{3})+$/.test(intPart) &&
        !/^\d{1,2}(?:,\d{2})+,\d{3}$/.test(intPart)
      ) {
        return null
      }
      normalized = `${intPart.replace(/,/g, '')}.${cleaned.slice(lastDot + 1)}`
    }
  } else if (lastComma !== -1) {
    const decimals = cleaned.length - lastComma - 1
    const singleComma = cleaned.indexOf(',') === lastComma
    if (singleComma && (decimals <= 2 || (decimals === 3 && cleaned.startsWith('0,')))) {
      normalized = cleaned.replace(',', '.')
    } else if (
      /^\d{1,3}(?:,\d{3})+$/.test(cleaned) ||
      /^\d{1,2}(?:,\d{2})+,\d{3}$/.test(cleaned)
    ) {
      normalized = cleaned.replace(/,/g, '')
    } else {
      return null
    }
  } else if (lastDot !== -1) {
    const decimals = cleaned.length - lastDot - 1
    const singleDot = cleaned.indexOf('.') === lastDot
    if (!singleDot) {
      if (!/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) return null
      normalized = cleaned.replace(/\./g, '')
    } else if (decimals === 3 && !cleaned.startsWith('0.') && lastDot <= 3) {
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

// Supports both tight ("US$77.01") and marketplace-spaced ("US $77.01", "AU $89.00", "C $45.00", "EUR €29.99", "Rs. 1,499") prefixes.
const PREFIX_TOKEN =
  '(?:' +
  '(?:US|CA|AU|NZ|HK|SG|MX|NT)[ \\u00A0]*[$＄]' +
  '|(?:CN|JP)[ \\u00A0]*[¥￥]' +
  '|(?:USD|CAD|AUD|NZD|HKD|SGD|MXN|TWD)(?:[ \\u00A0]*[$＄])?' +
  '|EUR(?:[ \\u00A0]*€)?|GBP(?:[ \\u00A0]*£)?|JPY(?:[ \\u00A0]*[¥￥])?|CNY(?:[ \\u00A0]*[¥￥])?|KRW(?:[ \\u00A0]*₩)?|INR(?:[ \\u00A0]*₹)?' +
  '|BRL(?:[ \\u00A0]*R\\$)?' +
  '|(?<![A-Za-z0-9-])C[ \\u00A0]+[$＄]' +
  '|R\\$|C\\$|A\\$|S\\$|S\\/' +
  '|Rs\\.?' +
  '|RMB|CHF|SEK|NOK|DKK|PLN|TRY|THB|PHP|VND|IDR|MYR|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN' +
  '|Rp|RM|[€£¥￥₹₩₺฿₱₫₪₴₦$＄]' +
  ')'

const SUFFIX_TOKEN =
  '(?:USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|RMB|HKD|SGD|CHF|SEK|NOK|DKK|KRW|INR|BRL|MXN|PLN|TRY|THB|PHP|VND|IDR|MYR|TWD|ZAR|ILS|AED|SAR|CZK|HUF|RON|ARS|CLP|COP|PEN|UAH|EGP|NGN|kr|Kr|KR|zł|Zł|Kč|Ft|lei|[€£¥￥₹₩₺฿₱₫₪₴₦円원])'

// Supports standard 3-digit grouping, Swiss apostrophe grouping, Indian 2-3 grouping, and plain decimals (up to 3 digits).
const NUM_PATTERN =
  '(?:' +
  '\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d{1,2})?' +
  '|\\d{1,3}(?:[.,\\s\\u00A0\\u202F\'’]\\d{3})+(?:[.,]\\d{1,2})?' +
  '|\\d+(?:[.,]\\d{1,3})?' +
  ')'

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
 * from a text string, skipping zero/Free, negative/savings, macro multipliers ($10M/$150k),
 * and per-unit prices.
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

    // Reject negative / minus-prefixed amounts (e.g. "-$20.00", "−$20.00", "–$20.00")
    const before = text.slice(Math.max(0, start - 28), start)
    if (/[−–—-]\s*$/.test(before)) continue
    // Reject savings / coupon amounts ("Save $10", "Save US $222.99", "You save $5")
    if (SAVINGS_PREFIX_RE.test(before)) continue

    // Prevent matching inside an alphanumeric identifier (e.g. "FOO100USD" or "USD100X")
    if (start > 0 && /[A-Za-z0-9]/.test(text[start - 1]!)) continue

    const currencyToken = groups.pre1 ?? groups.suf2
    const amountRaw = groups.num1 ?? groups.num2
    if (!currencyToken || !amountRaw) continue

    // Guard spaced "C $" against labels like "Plan C $29" / "Option C $19" -> treat as bare "$"
    let resolvedToken = currencyToken
    if (/^C[ \u00A0]+[$＄]$/.test(currencyToken) && SPACED_C_LABEL_RE.test(before)) {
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
    // Reject partial digit match or abbreviated macro/salary multipliers ("$10M", "$150k", "$2.5B", "$5 million")
    if (/^\d|^[.,]\d/.test(tail)) continue
    if (MAGNITUDE_SUFFIX_RE.test(tail)) continue
    // Skip per-unit prices ("$0.14/oz", "$2.50 / lb", "$0.05/count")
    if (PER_UNIT_RE.test(tail)) continue
    // Skip discount/credit/rebate suffix ("$15 off", "$10 cash back", "$25 credit")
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

  // Skip shipping-threshold / spend-more promos ("Free shipping on orders over $35")
  if (PROMO_THRESHOLD_RE.test(trimmed)) return null

  // Skip "Free" prices while preserving hyphenated adjectives ("interest-free", "duty-free")
  // and real prices that mention perks ("$29.99 · Free delivery")
  if (/(?<![A-Za-z]-)\bfree\b/i.test(trimmed) && !BENIGN_FREE_PERK_RE.test(trimmed)) return null

  const matches = parsePurchasePricesInText(trimmed, options)
  if (matches.length === 1) {
    const m = matches[0]!
    const prefix = m.start > 0 ? trimmed.slice(0, m.start) : ''
    const suffix = m.end < trimmed.length ? trimmed.slice(m.end) : ''

    // Skip unwrapped prose sentences where non-trivial text continues after the price
    // inside the same element (e.g. "Pay in 4 interest-free payments of $72.25 with Klarna"),
    // because CSS ::after would render detached at the end of the paragraph and replace mode
    // would erase the sentence. Wrapped spans (<span>$72.25</span>) have empty suffix and pass.
    if (suffix && !ALLOWED_TRAILING_PRICE_SUFFIX_RE.test(suffix)) {
      return null
    }

    const isApproxHint =
      (prefix.length > 0 && isApproxConversionHint(prefix)) ||
      (trimmed.startsWith('(') && trimmed.endsWith(')'))
    const hasSurroundingText =
      /[A-Za-z\u00C0-\u024F\u3040-\u9FFF\uAC00-\uD7AF]/.test(prefix) ||
      /[A-Za-z\u00C0-\u024F\u3040-\u9FFF\uAC00-\uD7AF]/.test(suffix)

    return {
      price: m.price,
      isApproxHint,
      ...(hasSurroundingText ? { hasSurroundingText: true } : {}),
    }
  }

  if (matches.length === 2) {
    const first = matches[0]!
    const second = matches[1]!
    if (first.price.currency === second.price.currency) return null

    const between = trimmed.slice(first.end, second.start)
    if (!DUAL_CONNECTOR_RE.test(between)) return null

    const suffixSecond = second.end < trimmed.length ? trimmed.slice(second.end) : ''
    if (suffixSecond && !ALLOWED_TRAILING_PRICE_SUFFIX_RE.test(suffixSecond)) {
      return null
    }

    const prefixFirst = first.start > 0 ? trimmed.slice(0, first.start) : ''
    const firstApprox = prefixFirst.length > 0 && isApproxConversionHint(prefixFirst)
    const secondApprox =
      isApproxConversionHint(between) || between.includes('(') || between.includes('[')

    if (!areEquivalentCurrencyPrices(first.price, second.price, firstApprox || secondApprox)) {
      return null
    }

    const hasSurroundingText =
      (!firstApprox && /[A-Za-z\u00C0-\u024F\u3040-\u9FFF\uAC00-\uD7AF]/.test(prefixFirst)) ||
      /[A-Za-z\u00C0-\u024F\u3040-\u9FFF\uAC00-\uD7AF]/.test(suffixSecond)

    if (firstApprox && !secondApprox) {
      return {
        price: second.price,
        alternativePrice: first.price,
        isApproxHint: false,
        ...(hasSurroundingText ? { hasSurroundingText: true } : {}),
      }
    }

    return {
      price: first.price,
      alternativePrice: second.price,
      isApproxHint: false,
      ...(hasSurroundingText ? { hasSurroundingText: true } : {}),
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
