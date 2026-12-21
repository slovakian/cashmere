import { describe, expect, test } from 'bun:test'
import {
  SUPPORTED_CURRENCIES,
  convertCurrency,
  getCurrencyInfo,
  isSupportedCurrency,
} from '../src/currencies.ts'

describe('offline USD-pivot currency table', () => {
  test('bundles at least 35 common currencies including USD, EUR, GBP, JPY, CAD, AUD', () => {
    expect(SUPPORTED_CURRENCIES.length).toBeGreaterThanOrEqual(35)
    for (const code of ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'INR', 'KRW', 'BRL', 'MXN', 'SEK']) {
      expect(isSupportedCurrency(code)).toBe(true)
      const info = getCurrencyInfo(code)
      expect(info).toBeDefined()
      expect(info?.symbol.length).toBeGreaterThan(0)
    }
  })

  test('returns identical amount for same-currency conversion without drift', () => {
    expect(convertCurrency(29.99, 'USD', 'USD')).toBe(29.99)
    expect(convertCurrency(1500, 'JPY', 'JPY')).toBe(1500)
  })

  test('converts foreign currencies through USD pivot cleanly and reversibly', () => {
    const eurToUsd = convertCurrency(100, 'EUR', 'USD')
    expect(eurToUsd).not.toBeNull()
    expect(eurToUsd!).toBeGreaterThan(95)
    expect(eurToUsd!).toBeLessThan(125)

    // Cross-currency pivot: EUR -> USD -> GBP
    const eurToGbp = convertCurrency(100, 'EUR', 'GBP')
    expect(eurToGbp).not.toBeNull()
    expect(eurToGbp!).toBeGreaterThan(75)
    expect(eurToGbp!).toBeLessThan(98)

    // Round trip A -> B -> A stays within floating point tolerance
    const roundTrip = convertCurrency(eurToGbp!, 'GBP', 'EUR')
    expect(roundTrip).not.toBeNull()
    expect(Math.abs(roundTrip! - 100)).toBeLessThan(1e-9)
  })

  test('returns null for unsupported currency codes or invalid amounts', () => {
    expect(convertCurrency(100, 'XXX' as never, 'USD')).toBeNull()
    expect(convertCurrency(Number.NaN, 'USD', 'EUR')).toBeNull()
    expect(convertCurrency(-10, 'USD', 'EUR')).toBeNull()
  })
})
