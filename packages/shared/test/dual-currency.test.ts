import { describe, expect, test } from 'bun:test'
import {
  areEquivalentCurrencyPrices,
  buildPageExchangeRates,
  calculateTimeCost,
  convertCurrency,
  DEFAULT_SETTINGS,
  resolvePageCurrencyHints,
  selectBestPriceForTimeCost,
  type CashmereSettings,
} from '../src/index.ts'

const makeSettings = (overrides: Partial<CashmereSettings> = {}): CashmereSettings => ({
  ...DEFAULT_SETTINGS,
  effectiveWage: 30,
  homeCurrency: 'USD',
  ...overrides,
})

describe('symbol-family-safe page currency hint resolution', () => {
  test('never lets JPY/EUR/GBP page metadata poison bare $', () => {
    // eBay serving JPY metadata to a shopper in Japan on ebay.com
    expect(resolvePageCurrencyHints('JPY', 'www.ebay.com')).toEqual({
      defaultDollarCurrency: 'USD',
      defaultYenCurrency: 'JPY',
      defaultKronaCurrency: 'SEK',
    })

    // eBay Canada serving JPY metadata to a shopper in Japan
    expect(resolvePageCurrencyHints('JPY', 'www.ebay.ca')).toEqual({
      defaultDollarCurrency: 'CAD',
      defaultYenCurrency: 'JPY',
      defaultKronaCurrency: 'SEK',
    })

    // European store serving EUR metadata
    expect(resolvePageCurrencyHints('EUR', 'www.ebay.com.au')).toEqual({
      defaultDollarCurrency: 'AUD',
      defaultYenCurrency: 'JPY',
      defaultKronaCurrency: 'SEK',
    })

    // Canadian Shopify store on .com with CAD metadata keeps CAD for bare $
    expect(resolvePageCurrencyHints('CAD', 'coolshop.com')).toEqual({
      defaultDollarCurrency: 'CAD',
      defaultYenCurrency: 'JPY',
      defaultKronaCurrency: 'SEK',
    })

    // Chinese site with CNY metadata sets defaultYenCurrency to CNY without poisoning $
    expect(resolvePageCurrencyHints('CNY', 'store.example.cn')).toEqual({
      defaultDollarCurrency: 'USD',
      defaultYenCurrency: 'CNY',
      defaultKronaCurrency: 'SEK',
    })
  })
})

describe('dual-currency equivalence detection (value-parity verification)', () => {
  test('matches real marketplace seller + approximate buyer currency pairs across currencies', () => {
    // Exact eBay Japan screenshot pair: US $77.01 vs Approximately JPY 12,459 (~161.8 JPY/USD vs static 152)
    expect(
      areEquivalentCurrencyPrices(
        { amount: 77.01, currency: 'USD' },
        { amount: 12459, currency: 'JPY' },
        true
      )
    ).toBe(true)

    // Without explicit approx cue (6.4% drift still well inside [0.75, 1.33])
    expect(
      areEquivalentCurrencyPrices(
        { amount: 77.01, currency: 'USD' },
        { amount: 12459, currency: 'JPY' },
        false
      )
    ).toBe(true)

    // EUR -> USD, GBP -> JPY, CAD -> EUR
    expect(
      areEquivalentCurrencyPrices(
        { amount: 49.99, currency: 'EUR' },
        { amount: 54.3, currency: 'USD' },
        true
      )
    ).toBe(true)
    expect(
      areEquivalentCurrencyPrices(
        { amount: 50, currency: 'GBP' },
        { amount: 9800, currency: 'JPY' },
        true
      )
    ).toBe(true)
    expect(
      areEquivalentCurrencyPrices(
        { amount: 100, currency: 'CAD' },
        { amount: 66.5, currency: 'EUR' },
        false
      )
    ).toBe(true)
  })

  test('rejects same-currency pairs and unrelated amounts like shipping or discounts', () => {
    // Same currency is never a dual-currency equivalent
    expect(
      areEquivalentCurrencyPrices(
        { amount: 77.01, currency: 'USD' },
        { amount: 77.01, currency: 'USD' },
        true
      )
    ).toBe(false)

    // Item price US $77.01 vs shipping JPY 1,004 (~$6.60) -> completely unrelated!
    expect(
      areEquivalentCurrencyPrices(
        { amount: 77.01, currency: 'USD' },
        { amount: 1004, currency: 'JPY' },
        true
      )
    ).toBe(false)

    // Different billing periods are rejected
    expect(
      areEquivalentCurrencyPrices(
        { amount: 15, currency: 'USD', billingPeriod: 'month' },
        { amount: 2400, currency: 'JPY', billingPeriod: 'year' },
        true
      )
    ).toBe(false)
  })

  test('validates both bounds and cross-bound rate consistency for dual-currency ranges', () => {
    expect(
      areEquivalentCurrencyPrices(
        { amount: 20, maxAmount: 50, currency: 'USD' },
        { amount: 3235, maxAmount: 8089, currency: 'JPY' },
        true
      )
    ).toBe(true)

    // Mismatched max bound rate -> rejected
    expect(
      areEquivalentCurrencyPrices(
        { amount: 20, maxAmount: 50, currency: 'USD' },
        { amount: 3235, maxAmount: 5000, currency: 'JPY' },
        true
      )
    ).toBe(false)
  })
})

describe('home-currency-first selection and page-level live FX calibration', () => {
  test('prefers exact homeCurrency from either side of a dual-currency pair', () => {
    const usd = { amount: 77.01, currency: 'USD' as const }
    const jpy = { amount: 12459, currency: 'JPY' as const }

    // USD earner in Japan -> picks exact USD (0% FX error)
    expect(selectBestPriceForTimeCost(usd, jpy, 'USD')).toEqual(usd)
    // JPY earner buying from US seller -> picks eBay's exact live JPY (0% FX drift!)
    expect(selectBestPriceForTimeCost(usd, jpy, 'JPY')).toEqual(jpy)
    // EUR earner in Japan -> falls back to canonical primary USD
    expect(selectBestPriceForTimeCost(usd, jpy, 'EUR')).toEqual(usd)
  })

  test('works even with convertForeignCurrencies disabled when alternative matches homeCurrency', () => {
    const jpyHomeOnly = makeSettings({
      homeCurrency: 'JPY',
      effectiveWage: 4500,
      convertForeignCurrencies: false,
    })
    const chosen = selectBestPriceForTimeCost(
      { amount: 77.01, currency: 'USD' },
      { amount: 12459, currency: 'JPY' },
      jpyHomeOnly.homeCurrency
    )
    // 12459 / 4500 * 60 = 166.12m -> 2h 46m
    expect(calculateTimeCost(chosen, jpyHomeOnly)?.formatted).toBe('2h 46m')
  })

  test('calibrates live page-local exchange rates from observed dual-currency pairs with zero network calls', () => {
    expect(buildPageExchangeRates([])).toBeUndefined()

    const pageRates = buildPageExchangeRates([
      {
        primary: { amount: 77.01, currency: 'USD' },
        alternative: { amount: 12459, currency: 'JPY' },
      },
      {
        primary: { amount: 25, currency: 'USD' },
        alternative: { amount: 4045, currency: 'JPY' },
      },
    ])
    expect(pageRates).toBeDefined()

    // Observed rate is ~161.788 JPY/USD (vs static 152 JPY/USD)
    const calibratedJpy = convertCurrency(100, 'USD', 'JPY', pageRates)!
    expect(calibratedJpy).toBeGreaterThan(16150)
    expect(calibratedJpy).toBeLessThan(16210)

    // Inverse direction JPY -> USD uses exact reciprocal
    const roundTripUsd = convertCurrency(calibratedJpy, 'JPY', 'USD', pageRates)!
    expect(Math.abs(roundTripUsd - 100)).toBeLessThan(1e-6)

    // Secondary USD-only item on the same page uses calibrated JPY rate for JPY earner
    const jpyUser = makeSettings({ homeCurrency: 'JPY', effectiveWage: 4500 })
    // Static rate would give 50 * 152 = 7600 JPY -> 1h 41m; calibrated gives 50 * 161.79 = 8089 JPY -> 1h 48m
    expect(calculateTimeCost({ amount: 50, currency: 'USD' }, jpyUser, pageRates)?.formatted).toBe(
      '1h 48m'
    )
  })
})
