import { describe, expect, test } from 'bun:test'
import { isWasOrStrikethroughHint, parseBillingPeriodText } from '../src/content/price-scanner.ts'

describe('price scanner special-case helpers', () => {
  test('recognizes crossed-out / was / MSRP price hints', () => {
    expect(isWasOrStrikethroughHint('DEL', '', '', '')).toBe(true)
    expect(isWasOrStrikethroughHint('S', '', '', '')).toBe(true)
    expect(isWasOrStrikethroughHint('SPAN', 'a-price a-text-price', '', '')).toBe(true)
    expect(isWasOrStrikethroughHint('SPAN', 'compare-at-price', '', '')).toBe(true)
    expect(isWasOrStrikethroughHint('SPAN', 'price', 'Original price $100', '')).toBe(true)
    expect(isWasOrStrikethroughHint('SPAN', 'price', '', 'line-through')).toBe(true)
    expect(isWasOrStrikethroughHint('SPAN', 'a-price', '$75.00', 'none')).toBe(false)
  })

  test('recognizes adjacent sibling billing periods for split subscription prices', () => {
    expect(parseBillingPeriodText('/mo')).toBe('month')
    expect(parseBillingPeriodText('/ month')).toBe('month')
    expect(parseBillingPeriodText('per month')).toBe('month')
    expect(parseBillingPeriodText('/yr')).toBe('year')
    expect(parseBillingPeriodText('billed annually')).toBe('year')
    expect(parseBillingPeriodText('/wk')).toBe('week')
    expect(parseBillingPeriodText('Free shipping')).toBeUndefined()
  })
})
