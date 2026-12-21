import { CURRENCY_TABLE } from './currencies.ts'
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
 * - Rejects unrelated amounts (shipping, discounts, other items) immediately.
 * - Tolerates real-world FX drift & marketplace conversion spread.
 * - For ranges, validates parity on both bounds and cross-bound ratio consistency.
 */
export function areEquivalentCurrencyPrices(
  a: PurchasePrice,
  b: PurchasePrice,
  hasApproxCue: boolean
): boolean {
  if (a.currency === b.currency) return false
  if (a.billingPeriod !== b.billingPeriod) return false

  const aHasMax = a.maxAmount !== undefined
  const bHasMax = b.maxAmount !== undefined
  if (aHasMax !== bHasMax) return false

  const rateA = CURRENCY_TABLE[a.currency]?.perUsd
  const rateB = CURRENCY_TABLE[b.currency]?.perUsd
  if (!rateA || !rateB) return false

  const usdA = a.amount / rateA
  const usdB = b.amount / rateB
  if (usdA <= 0 || usdB <= 0) return false

  const ratio = usdB / usdA
  // With explicit approx/conversion cue, allow wider FX drift for volatile currencies.
  // Without an explicit cue, keep a tighter band to prevent accidental pairing.
  const minBound = hasApproxCue ? 0.55 : 0.75
  const maxBound = hasApproxCue ? 1.82 : 1.33
  if (ratio < minBound || ratio > maxBound) return false

  if (aHasMax && bHasMax) {
    const maxUsdA = a.maxAmount! / rateA
    const maxUsdB = b.maxAmount! / rateB
    if (maxUsdA <= 0 || maxUsdB <= 0) return false
    const maxRatio = maxUsdB / maxUsdA
    if (maxRatio < minBound || maxRatio > maxBound) return false
    // Both bounds of a range must reflect the same underlying exchange rate (within 15% for rounding).
    const spread = Math.abs(maxRatio / ratio - 1)
    if (spread > 0.15) return false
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
    if (c1 === c2 || a1 <= 0 || a2 <= 0) return
    const forward = c1 < c2
    const base = forward ? c1 : c2
    const quote = forward ? c2 : c1
    const baseAmt = forward ? a1 : a2
    const quoteAmt = forward ? a2 : a1
    const key = `${base}|${quote}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { base, quote, samples: [] }
      buckets.set(key, bucket)
    }
    bucket.samples.push({ baseAmt, quoteAmt, ratio: quoteAmt / baseAmt })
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
