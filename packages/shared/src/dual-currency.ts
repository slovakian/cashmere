import { CURRENCY_TABLE, isSupportedCurrency } from './currencies.ts'
import type { CurrencyCode, PageExchangeRates, PurchasePrice } from './types.ts'

export interface DualCurrencyPair {
  readonly primary: PurchasePrice
  readonly alternative: PurchasePrice
}

/**
 * Verifies whether two Purchase Prices in different currencies represent the same
 * underlying monetary value (e.g. seller currency "US $77.01" and buyer approximate
 * currency "Approximately JPY 12,459"), using our bundled USD-pivot table for
 * cross-currency value-parity validation.
 *
 * Zero network calls, O(1) arithmetic:
 * - Strictly symmetric: areEquivalentCurrencyPrices(a, b, cue) === areEquivalentCurrencyPrices(b, a, cue)
 * - Strictly irreflexive on same currency; rejects NaN/Infinity and malformed ranges.
 * - Tolerates real-world FX drift & marketplace conversion spread.
 * - For ranges, validates parity on both bounds and symmetric cross-bound ratio consistency.
 */
export function areEquivalentCurrencyPrices(
  a: PurchasePrice,
  b: PurchasePrice,
  hasApproxCue: boolean
): boolean {
  if (a.currency === b.currency) return false
  if (a.billingPeriod !== b.billingPeriod) return false
  if (!isSupportedCurrency(a.currency) || !isSupportedCurrency(b.currency)) return false

  const aHasMax = a.maxAmount !== undefined
  const bHasMax = b.maxAmount !== undefined
  if (aHasMax !== bHasMax) return false

  if (!Number.isFinite(a.amount) || !Number.isFinite(b.amount) || a.amount <= 0 || b.amount <= 0) {
    return false
  }

  const rateA = CURRENCY_TABLE[a.currency].perUsd
  const rateB = CURRENCY_TABLE[b.currency].perUsd
  const usdA = a.amount / rateA
  const usdB = b.amount / rateB
  if (!Number.isFinite(usdA) || !Number.isFinite(usdB) || usdA <= 0 || usdB <= 0) return false

  // Symmetric multiplicative factor bound: max(usdB/usdA, usdA/usdB) <= maxFactor
  // With explicit approx/conversion cue, allow wider FX drift (~1.82x / 0.55x).
  // Without an explicit cue, keep a tighter band (~4/3x / 0.75x) to prevent accidental pairing.
  const maxFactor = hasApproxCue ? 1.82 : 4 / 3
  if (usdB > usdA * maxFactor || usdA > usdB * maxFactor) return false

  if (aHasMax && bHasMax) {
    const maxA = a.maxAmount!
    const maxB = b.maxAmount!
    if (!Number.isFinite(maxA) || !Number.isFinite(maxB) || maxA <= a.amount || maxB <= b.amount) {
      return false
    }
    const maxUsdA = maxA / rateA
    const maxUsdB = maxB / rateB
    if (!Number.isFinite(maxUsdA) || !Number.isFinite(maxUsdB) || maxUsdA <= 0 || maxUsdB <= 0) {
      return false
    }
    if (maxUsdB > maxUsdA * maxFactor || maxUsdA > maxUsdB * maxFactor) return false

    // Symmetric cross-bound consistency: (maxUsdB/maxUsdA) and (usdB/usdA) within 1.15x of each other.
    // Rewritten as cross-products so swapping (a, b) evaluates the exact same inequalities.
    const lhs = maxUsdB * usdA
    const rhs = maxUsdA * usdB
    if (!Number.isFinite(lhs) || !Number.isFinite(rhs) || lhs <= 0 || rhs <= 0) return false
    if (lhs > rhs * 1.15 || rhs > lhs * 1.15) return false
  }

  return true
}

/**
 * Selects the highest-accuracy PurchasePrice from a primary/alternative dual-currency
 * pair for calculating Time Cost in the user's home currency:
 * - If primary is already in homeCurrency -> zero FX conversion error.
 * - If alternative is in homeCurrency -> uses the marketplace's exact live conversion
 *   into homeCurrency (zero FX drift, and works even when foreign conversion is off).
 * - Otherwise -> uses the canonical primary price.
 */
export function selectBestPriceForTimeCost(
  primary: PurchasePrice,
  alternative: PurchasePrice | undefined,
  homeCurrency: CurrencyCode
): PurchasePrice {
  if (primary.currency === homeCurrency) return primary
  if (alternative && alternative.currency === homeCurrency) return alternative
  return primary
}

interface RateSample {
  readonly baseAmt: number
  readonly quoteAmt: number
  readonly ratio: number
}

/**
 * Extracts a lightweight, page-scoped live exchange-rate table from verified
 * dual-currency pairs observed on the current page (e.g. eBay showing both
 * US $77.01 and Approximately JPY 12,459 reveals the live USD <-> JPY rate).
 *
 * - Returns `undefined` when no dual-currency pairs exist (zero allocation on
 *   single-currency pages).
 * - Uses median-filtered, amount-weighted ratios to eliminate both outliers
 *   and small-amount rounding noise.
 * - Zero network calls, zero extra permissions, O(k) in number of pairs.
 */
export function buildPageExchangeRates(
  pairs: readonly DualCurrencyPair[]
): PageExchangeRates | undefined {
  if (pairs.length === 0) return undefined

  const buckets = new Map<string, { base: CurrencyCode; quote: CurrencyCode; samples: RateSample[] }>()

  const pushSample = (
    c1: CurrencyCode,
    a1: number,
    c2: CurrencyCode,
    a2: number
  ) => {
    if (
      c1 === c2 ||
      !isSupportedCurrency(c1) ||
      !isSupportedCurrency(c2) ||
      !Number.isFinite(a1) ||
      !Number.isFinite(a2) ||
      a1 <= 0 ||
      a2 <= 0
    ) {
      return
    }
    const forward = c1 < c2
    const base = forward ? c1 : c2
    const quote = forward ? c2 : c1
    const baseAmt = forward ? a1 : a2
    const quoteAmt = forward ? a2 : a1
    const ratio = quoteAmt / baseAmt
    if (!Number.isFinite(ratio) || ratio <= 0) return
    const key = `${base}|${quote}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { base, quote, samples: [] }
      buckets.set(key, bucket)
    }
    bucket.samples.push({ baseAmt, quoteAmt, ratio })
  }

  for (let i = 0; i < pairs.length; i++) {
    const { primary, alternative } = pairs[i]!
    pushSample(primary.currency, primary.amount, alternative.currency, alternative.amount)
    if (primary.maxAmount !== undefined && alternative.maxAmount !== undefined) {
      pushSample(primary.currency, primary.maxAmount, alternative.currency, alternative.maxAmount)
    }
  }

  if (buckets.size === 0) return undefined

  const direct = new Map<string, number>()
  const perUsd = new Map<CurrencyCode, number>()

  for (const { base, quote, samples } of buckets.values()) {
    let rate: number
    if (samples.length === 1) {
      rate = samples[0]!.ratio
    } else {
      const sorted = samples.map((s) => s.ratio).sort((x, y) => x - y)
      const mid = sorted.length >> 1
      const median =
        sorted.length % 2 === 1
          ? sorted[mid]!
          : (sorted[mid - 1]! + sorted[mid]!) / 2

      let baseSum = 0
      let quoteSum = 0
      for (const s of samples) {
        if (Math.abs(s.ratio / median - 1) <= 0.08) {
          baseSum += s.baseAmt
          quoteSum += s.quoteAmt
        }
      }
      rate = baseSum > 0 && quoteSum > 0 ? quoteSum / baseSum : median
    }

    if (!Number.isFinite(rate) || rate <= 0) continue

    direct.set(`${base}->${quote}`, rate)
    direct.set(`${quote}->${base}`, 1 / rate)

    if (base === 'USD') {
      perUsd.set(quote, rate)
    } else if (quote === 'USD') {
      perUsd.set(base, 1 / rate)
    }
  }

  if (direct.size === 0) return undefined
  return { direct, perUsd }
}
