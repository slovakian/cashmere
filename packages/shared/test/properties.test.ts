import { describe, expect, test } from 'bun:test'
import {
  CURRENCY_TABLE,
  DEFAULT_SETTINGS,
  SUPPORTED_CURRENCIES,
  areEquivalentCurrencyPrices,
  buildPageExchangeRates,
  calculateTimeCost,
  convertCurrency,
  formatCostAnnotation,
  getSiteOverride,
  mightContainCurrencyHint,
  mightContainPrice,
  normalizeHostname,
  normalizeSettings,
  parseLocalizedNumber,
  parsePurchasePrice,
  parsePurchasePriceWithAlternative,
  parsePurchasePricesInText,
  resolvePageActivation,
  resolvePageCurrencyHints,
  selectBestPriceForTimeCost,
  withSiteOverride,
  type BillingPeriod,
  type CashmereSettings,
  type CurrencyCode,
  type DisplayMode,
  type DualCurrencyPair,
  type PurchasePrice,
  type TimeFormat,
  type VisualStyle,
} from '../src/index.ts'

/** Deterministic PRNG (Mulberry32) so randomized property tests are reproducible. */
function makeRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!
}

const ALL_CODES = SUPPORTED_CURRENCIES.map((c) => c.code)
const DISPLAY_MODES: readonly DisplayMode[] = ['inline', 'floating', 'replace', 'hover']
const VISUAL_STYLES: readonly VisualStyle[] = ['subtle', 'pill']
const TIME_FORMATS: readonly TimeFormat[] = ['hours_minutes', 'decimal_hours']
const BILLING_PERIODS: readonly (BillingPeriod | undefined)[] = [
  undefined,
  'day',
  'week',
  'month',
  'quarter',
  'year',
]

describe('property tests: localized numbers & price parsing invariants', () => {
  test('pre-filter soundness: every parseable price across all 40 currencies passes mightContainPrice and mightContainCurrencyHint', () => {
    const rng = makeRng(0x5eed1001)
    const samples: string[] = [
      // Known edge cases for non-ASCII / punctuation symbols and tight spacing
      '100 zł',
      '29,99 Zł',
      '250 Kč',
      'S/ 45.00',
      'S/45.00',
      'USD29.99',
      'CHF49.90',
      '199kr',
      '250Ft',
      '49.99EUR',
      '50lei',
      'Rs. 1,499',
      '12,459円',
      '25,000원',
      '1.299,99 €',
      "CHF 1'299.00",
      '₹1,25,000',
    ]

    const suffixOnlySymbols = new Set(['kr', 'zł', 'Kč', 'Ft', 'lei'])
    for (const info of SUPPORTED_CURRENCIES) {
      for (let i = 0; i < 6; i++) {
        const amt = (Math.floor(rng() * 50000) + 100) / 100
        const formatted = amt.toFixed(2)
        samples.push(`${info.code} ${formatted}`)
        samples.push(`${info.code}${formatted}`)
        samples.push(`${formatted} ${info.code}`)
        samples.push(`${formatted}${info.code}`)
        if (suffixOnlySymbols.has(info.symbol)) {
          samples.push(`${formatted} ${info.symbol}`)
          samples.push(`${formatted}${info.symbol}`)
        } else if (info.symbol !== 'R') {
          // ZAR symbol 'R' is intentionally ISO-code-only to avoid false positives on plain English 'R'
          samples.push(`${info.symbol}${formatted}`)
          samples.push(`${info.symbol} ${formatted}`)
        }
      }
    }

    for (const text of samples) {
      const parsed = parsePurchasePrice(text)
      if (!parsed) {
        throw new Error(`Expected parsePurchasePrice(${JSON.stringify(text)}) to succeed`)
      }
      expect(mightContainPrice(text)).toBe(true)
      expect(mightContainCurrencyHint(text)).toBe(true)
      expect(Number.isFinite(parsed.amount)).toBe(true)
      expect(parsed.amount).toBeGreaterThan(0)
    }
  })

  test('parseLocalizedNumber rejects malformed separators and round-trips valid US/EU/Swiss/Indian numbers', () => {
    const malformed = [
      '',
      '   ',
      '.',
      ',',
      '12.',
      '12,',
      '.5',
      ',5',
      '1..2',
      '1,,2',
      '1.,2',
      '1,.2',
      '1.2.3',
      '1,2,3',
      '1.23,45',
      '1,23.45',
      '1,299,',
      '1.299.',
      '-10',
      'abc',
    ]
    for (const bad of malformed) {
      expect(parseLocalizedNumber(bad)).toBeNull()
    }

    const rng = makeRng(0x5eed1002)
    for (let i = 0; i < 300; i++) {
      const intPart = Math.floor(rng() * 999_999) + 1
      const cents = Math.floor(rng() * 100)
      const centsStr = String(cents).padStart(2, '0')
      const us = `${intPart.toLocaleString('en-US')}.${centsStr}`
      const eu = `${intPart.toLocaleString('de-DE')},${centsStr}`
      const expected = Number(`${intPart}.${centsStr}`)

      expect(parseLocalizedNumber(us)).toBeCloseTo(expected, 6)
      expect(parseLocalizedNumber(eu)).toBeCloseTo(expected, 6)
    }
  })

  test('parsePurchasePricesInText always returns strictly positive finite amounts, valid offsets, and maxAmount > amount', () => {
    const rng = makeRng(0x5eed1003)
    const separators = [' - ', ' – ', ' to ', ' ~ ']
    for (let i = 0; i < 250; i++) {
      const code = pick(rng, ALL_CODES)
      const a = Math.round((rng() * 2000 + 1) * 100) / 100
      const b = Math.round((rng() * 2000 + 1) * 100) / 100
      const sep = pick(rng, separators)
      const text = `${code} ${a.toFixed(2)}${sep}${code} ${b.toFixed(2)}`
      const matches = parsePurchasePricesInText(text)
      for (const m of matches) {
        expect(m.start).toBeGreaterThanOrEqual(0)
        expect(m.end).toBeGreaterThan(m.start)
        expect(m.end).toBeLessThanOrEqual(text.length)
        expect(m.raw).toBe(text.slice(m.start, m.end))
        expect(Number.isFinite(m.price.amount)).toBe(true)
        expect(m.price.amount).toBeGreaterThan(0)
        if (m.price.maxAmount !== undefined) {
          expect(Number.isFinite(m.price.maxAmount)).toBe(true)
          expect(m.price.maxAmount).toBeGreaterThan(m.price.amount)
        }
      }
    }
  })

  test('parsePurchasePriceWithAlternative rejects trailing prose consistently for single and dual-currency inputs', () => {
    expect(
      parsePurchasePriceWithAlternative(
        'US $77.01 (approx. JPY 12,459) with Klarna or Afterpay in a sentence.'
      )
    ).toBeNull()
    expect(
      parsePurchasePriceWithAlternative('Total: US $77.01 (approx. JPY 12,459)')?.hasSurroundingText
    ).toBe(true)
  })
})

describe('property tests: dual-currency equivalence & FX calibration invariants', () => {
  test('areEquivalentCurrencyPrices is strictly symmetric, irreflexive, and rejects NaN/Infinity/malformed ranges', () => {
    const rng = makeRng(0x5eed2001)

    // Non-finite & invalid inputs must NEVER return true
    expect(
      areEquivalentCurrencyPrices(
        { amount: Number.NaN, currency: 'USD' },
        { amount: 100, currency: 'EUR' },
        true
      )
    ).toBe(false)
    expect(
      areEquivalentCurrencyPrices(
        { amount: Number.POSITIVE_INFINITY, currency: 'USD' },
        { amount: Number.POSITIVE_INFINITY, currency: 'EUR' },
        true
      )
    ).toBe(false)
    expect(
      areEquivalentCurrencyPrices(
        { amount: 50, maxAmount: 20, currency: 'USD' },
        { amount: 46, maxAmount: 18.4, currency: 'EUR' },
        true
      )
    ).toBe(false)

    // Explicit boundary symmetry checks (previously counterexamples!)
    expect(
      areEquivalentCurrencyPrices(
        { amount: 100, currency: 'USD' },
        { amount: 75.1 * CURRENCY_TABLE.EUR.perUsd, currency: 'EUR' },
        false
      )
    ).toBe(
      areEquivalentCurrencyPrices(
        { amount: 75.1 * CURRENCY_TABLE.EUR.perUsd, currency: 'EUR' },
        { amount: 100, currency: 'USD' },
        false
      )
    )
    expect(
      areEquivalentCurrencyPrices(
        { amount: 100, currency: 'USD' },
        { amount: 181.9 * CURRENCY_TABLE.EUR.perUsd, currency: 'EUR' },
        true
      )
    ).toBe(
      areEquivalentCurrencyPrices(
        { amount: 181.9 * CURRENCY_TABLE.EUR.perUsd, currency: 'EUR' },
        { amount: 100, currency: 'USD' },
        true
      )
    )
    expect(
      areEquivalentCurrencyPrices(
        { amount: 100, maxAmount: 200, currency: 'USD' },
        { amount: 100 * CURRENCY_TABLE.EUR.perUsd, maxAmount: 172 * CURRENCY_TABLE.EUR.perUsd, currency: 'EUR' },
        true
      )
    ).toBe(
      areEquivalentCurrencyPrices(
        { amount: 100 * CURRENCY_TABLE.EUR.perUsd, maxAmount: 172 * CURRENCY_TABLE.EUR.perUsd, currency: 'EUR' },
        { amount: 100, maxAmount: 200, currency: 'USD' },
        true
      )
    )

    // Randomized symmetry & irreflexivity across 600 pairs (including ranges)
    for (let i = 0; i < 600; i++) {
      const cA = pick(rng, ALL_CODES)
      const cB = pick(rng, ALL_CODES)
      const baseUsd = rng() * 500 + 1
      // Sample ratios right around both tight and loose boundaries to stress asymmetry
      const factor = 0.4 + rng() * 1.8
      const amtA = baseUsd * CURRENCY_TABLE[cA].perUsd
      const amtB = baseUsd * factor * CURRENCY_TABLE[cB].perUsd
      const isRange = rng() < 0.4
      const spreadFactor = 0.8 + rng() * 0.4
      const period = pick(rng, BILLING_PERIODS)

      const a: PurchasePrice = {
        amount: amtA,
        currency: cA,
        ...(isRange ? { maxAmount: amtA * (1.2 + rng() * 2) } : {}),
        ...(period ? { billingPeriod: period } : {}),
      }
      const b: PurchasePrice = {
        amount: amtB,
        currency: cB,
        ...(isRange
          ? { maxAmount: amtB * (a.maxAmount! / a.amount) * spreadFactor }
          : {}),
        ...(period ? { billingPeriod: period } : {}),
      }

      // Irreflexive on same currency
      expect(areEquivalentCurrencyPrices(a, a, true)).toBe(false)
      expect(areEquivalentCurrencyPrices(a, a, false)).toBe(false)

      // Strictly symmetric for both hasApproxCue values
      expect(areEquivalentCurrencyPrices(a, b, true)).toBe(areEquivalentCurrencyPrices(b, a, true))
      expect(areEquivalentCurrencyPrices(a, b, false)).toBe(areEquivalentCurrencyPrices(b, a, false))
    }
  })

  test('buildPageExchangeRates & convertCurrency preserve positivity, finiteness, order-independence, and reciprocal round-trips', () => {
    const rng = makeRng(0x5eed2002)

    // Non-finite samples must be ignored rather than poisoning valid pairs
    const poisoned = buildPageExchangeRates([
      {
        primary: { amount: Number.NaN, currency: 'USD' },
        alternative: { amount: 150, currency: 'JPY' },
      },
      {
        primary: { amount: 100, currency: 'USD' },
        alternative: { amount: 16000, currency: 'JPY' },
      },
    ])
    expect(poisoned).toBeDefined()
    expect(convertCurrency(10, 'USD', 'JPY', poisoned)).toBeCloseTo(1600, 6)

    // Overflowing conversion must return null (never Infinity)
    expect(convertCurrency(Number.MAX_VALUE, 'EUR', 'VND')).toBeNull()

    // Trailing dot in hostname behaves identically to canonical hostname
    expect(resolvePageCurrencyHints(null, 'www.ebay.ca.')).toEqual(
      resolvePageCurrencyHints(null, 'www.ebay.ca')
    )

    for (let i = 0; i < 200; i++) {
      const cA = pick(rng, ALL_CODES)
      let cB = pick(rng, ALL_CODES)
      if (cB === cA) cB = cA === 'USD' ? 'EUR' : 'USD'

      const trueRate = (CURRENCY_TABLE[cB].perUsd / CURRENCY_TABLE[cA].perUsd) * (0.85 + rng() * 0.3)
      const pairs: DualCurrencyPair[] = []
      const swappedPairs: DualCurrencyPair[] = []
      const count = 1 + Math.floor(rng() * 5)
      for (let k = 0; k < count; k++) {
        const aAmt = Math.round((rng() * 500 + 5) * 100) / 100
        const bAmt = aAmt * trueRate * (0.99 + rng() * 0.02)
        pairs.push({
          primary: { amount: aAmt, currency: cA },
          alternative: { amount: bAmt, currency: cB },
        })
        swappedPairs.push({
          primary: { amount: bAmt, currency: cB },
          alternative: { amount: aAmt, currency: cA },
        })
      }

      const rates1 = buildPageExchangeRates(pairs)!
      const rates2 = buildPageExchangeRates(swappedPairs)!
      expect(rates1).toBeDefined()
      expect(rates2).toBeDefined()

      const rAB = rates1.direct.get(`${cA}->${cB}`)!
      const rBA = rates1.direct.get(`${cB}->${cA}`)!
      expect(rAB).toBeGreaterThan(0)
      expect(rBA).toBeGreaterThan(0)
      expect(rAB * rBA).toBeCloseTo(1, 9)
      expect(rAB).toBeCloseTo(rates2.direct.get(`${cA}->${cB}`)!, 9)

      const x = rng() * 1000 + 1
      const y = convertCurrency(x, cA, cB, rates1)!
      const back = convertCurrency(y, cB, cA, rates1)!
      expect(Number.isFinite(y)).toBe(true)
      expect(y).toBeGreaterThan(0)
      expect(back).toBeCloseTo(x, 6)

      // selectBestPriceForTimeCost always picks homeCurrency if present in pair
      const chosenA = selectBestPriceForTimeCost(pairs[0]!.primary, pairs[0]!.alternative, cA)
      const chosenB = selectBestPriceForTimeCost(pairs[0]!.primary, pairs[0]!.alternative, cB)
      expect(chosenA.currency).toBe(cA)
      expect(chosenB.currency).toBe(cB)
    }
  })
})

describe('property tests: Time Cost formatting & settings normalization invariants', () => {
  test('calculateTimeCost never emits 0 workdays, 0m, 0h, NaN, or Infinity and handles fractional workdays accurately', () => {
    // Explicit regression tests for counterexamples discovered during invariant audit:
    const h75: CashmereSettings = {
      ...DEFAULT_SETTINGS,
      effectiveWage: 20,
      useWorkdays: true,
      hoursPerWorkday: 7.5,
    }
    expect(calculateTimeCost({ amount: 150, currency: 'USD' }, h75)?.formatted).toBe('1 workday')

    const h84: CashmereSettings = {
      ...DEFAULT_SETTINGS,
      effectiveWage: 20,
      useWorkdays: true,
      hoursPerWorkday: 8.4,
    }
    expect(calculateTimeCost({ amount: 168, currency: 'USD' }, h84)?.formatted).toBe('1 workday')

    // Overflow price / tiny wage must return null instead of "Infinityh"
    expect(
      calculateTimeCost(
        { amount: Number.MAX_VALUE, currency: 'USD' },
        { ...DEFAULT_SETTINGS, effectiveWage: 0.01 }
      )
    ).toBeNull()

    // Unnormalized zero hoursPerWorkday must never produce Infinity workdays
    const zeroWorkday = calculateTimeCost(
      { amount: 200, currency: 'USD' },
      { ...DEFAULT_SETTINGS, effectiveWage: 25, useWorkdays: true, hoursPerWorkday: 0 }
    )
    expect(zeroWorkday?.formatted).toBe('8h')

    const rng = makeRng(0x5eed3001)
    for (let i = 0; i < 600; i++) {
      const wage = Math.round((0.5 + rng() * 200) * 100) / 100
      const hpw = Math.round((1 + rng() * 23) * 10) / 10
      const settings: CashmereSettings = {
        ...DEFAULT_SETTINGS,
        effectiveWage: wage,
        homeCurrency: pick(rng, ALL_CODES),
        displayMode: pick(rng, DISPLAY_MODES),
        visualStyle: pick(rng, VISUAL_STYLES),
        timeFormat: pick(rng, TIME_FORMATS),
        useWorkdays: rng() < 0.5,
        hoursPerWorkday: hpw,
        showUnderOneMinute: rng() < 0.4,
        minMinutesThreshold: Math.floor(rng() * 15),
        convertForeignCurrencies: true,
      }
      const amt1 = Math.round((rng() * 5000 + 0.05) * 100) / 100
      const amt2 = amt1 + Math.round((rng() * 500 + 0.05) * 100) / 100
      const currency = pick(rng, ALL_CODES)
      const tc1 = calculateTimeCost({ amount: amt1, currency }, settings)
      const tc2 = calculateTimeCost({ amount: amt2, currency }, settings)

      for (const tc of [tc1, tc2]) {
        if (!tc) continue
        expect(Number.isFinite(tc.minutes)).toBe(true)
        expect(tc.minutes).toBeGreaterThan(0)
        expect(tc.formatted).not.toMatch(/\bNaN\b|\bInfinity\b|^0m$|^0h$|^0 workdays?\b/)
        const ann = formatCostAnnotation(tc, settings.displayMode, settings.visualStyle)
        expect(ann.length).toBeGreaterThan(0)
      }

      // Monotonicity: larger price in same currency never has smaller time cost
      if (tc1 && tc2) {
        expect(tc2.minutes).toBeGreaterThanOrEqual(tc1.minutes)
      }
      if (tc1) {
        expect(tc2).not.toBeNull()
      }
    }
  })

  test('normalizeSettings is strictly idempotent, rejects prototype keys, and guarantees effectiveWage is null or finite > 0', () => {
    // Explicit regressions for counterexamples found during audit:
    expect(normalizeSettings({ effectiveWage: 0.004 }).effectiveWage).toBeNull()
    expect(normalizeSettings({ effectiveWage: Number.MAX_VALUE }).effectiveWage).toBeNull()
    expect(Object.is(normalizeSettings({ revision: -0 }).revision, 0)).toBe(true)
    expect(Object.is(normalizeSettings({ minMinutesThreshold: -0 }).minMinutesThreshold, 0)).toBe(
      true
    )

    // Prototype keys must never leak Object.prototype properties as Site Overrides!
    expect(getSiteOverride(DEFAULT_SETTINGS, 'constructor')).toBe('auto')
    expect(getSiteOverride(DEFAULT_SETTINGS, '__proto__')).toBe('auto')
    expect(getSiteOverride(DEFAULT_SETTINGS, 'toString')).toBe('auto')
    const protoPayload = JSON.parse(
      '{"siteOverrides":{"__proto__":"force_on","constructor":"force_off","prototype":"force_on","www.Amazon.com.":"force_on"}}'
    )
    const normProto = normalizeSettings(protoPayload)
    expect(getSiteOverride(normProto, '__proto__')).toBe('auto')
    expect(getSiteOverride(normProto, 'constructor')).toBe('auto')
    expect(getSiteOverride(normProto, 'prototype')).toBe('auto')
    expect(getSiteOverride(normProto, 'amazon.com')).toBe('force_on')

    // withSiteOverride is a no-op when override doesn't change
    const s1 = normalizeSettings({ effectiveWage: 30, revision: 2 })
    expect(withSiteOverride(s1, 'amazon.com', 'auto')).toBe(s1)
    const s2 = withSiteOverride(s1, 'amazon.com', 'force_on')
    expect(s2.revision).toBe(3)
    expect(withSiteOverride(s2, 'amazon.com', 'force_on')).toBe(s2)

    const rng = makeRng(0x5eed3002)
    const weirdValues: unknown[] = [
      null,
      undefined,
      0,
      -0,
      0.001,
      0.004,
      0.005,
      0.01,
      25.1234,
      -10,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_VALUE,
      Number.MAX_SAFE_INTEGER + 10,
      'USD',
      'INVALID',
      true,
      false,
      {},
      [],
      'hover',
      'floating',
      'hide',
      'inline',
      'replace',
    ]

    for (let i = 0; i < 400; i++) {
      const raw =
        rng() < 0.1
          ? pick(rng, weirdValues)
          : {
              effectiveWage: pick(rng, weirdValues),
              homeCurrency: pick(rng, [...ALL_CODES, ...weirdValues]),
              enabled: pick(rng, weirdValues),
              displayMode: pick(rng, weirdValues),
              tightSpaceBehavior: pick(rng, weirdValues),
              visualStyle: pick(rng, weirdValues),
              timeFormat: pick(rng, weirdValues),
              useWorkdays: pick(rng, weirdValues),
              hoursPerWorkday: pick(rng, weirdValues),
              showUnderOneMinute: pick(rng, weirdValues),
              minMinutesThreshold: pick(rng, weirdValues),
              convertForeignCurrencies: pick(rng, weirdValues),
              siteOverrides:
                rng() < 0.2
                  ? pick(rng, weirdValues)
                  : {
                      'www.Shop.com': pick(rng, ['force_on', 'force_off', 'auto', 'bogus']),
                      constructor: 'force_on',
                      '': 'force_off',
                    },
              revision: pick(rng, weirdValues),
            }

      const once = normalizeSettings(raw)
      const twice = normalizeSettings(once)

      // Strict idempotence
      expect(twice).toEqual(once)

      // Domain invariants
      if (once.effectiveWage !== null) {
        expect(Number.isFinite(once.effectiveWage)).toBe(true)
        expect(once.effectiveWage).toBeGreaterThan(0)
      }
      expect(once.hoursPerWorkday).toBeGreaterThanOrEqual(1)
      expect(once.hoursPerWorkday).toBeLessThanOrEqual(24)
      expect(once.minMinutesThreshold).toBeGreaterThanOrEqual(0)
      expect(Number.isSafeInteger(once.revision)).toBe(true)
      expect(once.revision).toBeGreaterThanOrEqual(0)

      // Activation policy invariant: asleep iff wage unset or disabled
      if (once.effectiveWage === null || !once.enabled) {
        expect(resolvePageActivation(once, 'shop.com', true)).toBe(false)
        expect(resolvePageActivation(once, 'shop.com', false)).toBe(false)
      }
      expect(normalizeHostname('https://WWW.Example.COM./path')).toBe('example.com')
    }
  })
})
