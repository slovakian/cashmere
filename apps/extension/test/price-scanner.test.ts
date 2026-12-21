import { describe, expect, test } from 'bun:test'
import {
  foldDualCurrencyTargets,
  isWasOrStrikethroughHint,
  parseBillingPeriodText,
  type ScannedPriceCandidate,
} from '../src/content/price-scanner.ts'

function makeFakeElement(
  tagName: string,
  textContent: string,
  parentElement: HTMLElement | null = null
): HTMLElement {
  return {
    tagName,
    textContent,
    parentElement,
    hasAttribute: () => false,
  } as unknown as HTMLElement
}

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

  test('folds adjacent dual-currency siblings inside the same price block and suppresses secondary duplicate', () => {
    const priceBlock = makeFakeElement('DIV', 'US $77.01 Approximately JPY 12,459')
    const primaryWrap = makeFakeElement('DIV', 'US $77.01', priceBlock)
    const primaryEl = makeFakeElement('SPAN', 'US $77.01', primaryWrap)
    const approxWrap = makeFakeElement('DIV', 'Approximately JPY 12,459', priceBlock)
    const approxEl = makeFakeElement('SPAN', 'JPY 12,459', approxWrap)

    const candidates: ScannedPriceCandidate[] = [
      {
        element: primaryEl,
        price: { amount: 77.01, currency: 'USD' },
        rawText: 'US $77.01',
        isApproxHint: false,
      },
      {
        element: approxEl,
        price: { amount: 12459, currency: 'JPY' },
        rawText: 'JPY 12,459',
        isApproxHint: true,
      },
    ]

    const folded = foldDualCurrencyTargets(candidates)
    expect(folded).toHaveLength(1)
    expect(folded[0]?.element).toBe(primaryEl)
    expect(folded[0]?.price).toEqual({ amount: 77.01, currency: 'USD' })
    expect(folded[0]?.alternativePrice).toEqual({ amount: 12459, currency: 'JPY' })
  })

  test('does not fold prices across distinct product card boundaries (<li>)', () => {
    const list = makeFakeElement('UL', 'US $77.01 JPY 12,459')
    const li1 = makeFakeElement('LI', 'US $77.01', list)
    const li2 = makeFakeElement('LI', 'JPY 12,459', list)
    const el1 = makeFakeElement('SPAN', 'US $77.01', li1)
    const el2 = makeFakeElement('SPAN', 'JPY 12,459', li2)

    const folded = foldDualCurrencyTargets([
      {
        element: el1,
        price: { amount: 77.01, currency: 'USD' },
        rawText: 'US $77.01',
        isApproxHint: false,
      },
      {
        element: el2,
        price: { amount: 12459, currency: 'JPY' },
        rawText: 'JPY 12,459',
        isApproxHint: false,
      },
    ])

    expect(folded).toHaveLength(2)
    expect(folded[0]?.alternativePrice).toBeUndefined()
    expect(folded[1]?.alternativePrice).toBeUndefined()
  })
})
