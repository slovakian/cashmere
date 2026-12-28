import { describe, expect, test } from 'bun:test'
import {
  parsePurchasePrice,
  parsePurchasePricesInText,
  parsePurchasePriceWithAlternative,
} from '../src/price-parser.ts'

describe('Purchase Price parser', () => {
  test('parses standard single prices across global currencies and number formats', () => {
    expect(parsePurchasePrice('$29.99')).toEqual({ amount: 29.99, currency: 'USD' })
    expect(parsePurchasePrice('$1,299.00')).toEqual({ amount: 1299, currency: 'USD' })
    expect(parsePurchasePrice('US$49.50')).toEqual({ amount: 49.5, currency: 'USD' })
    expect(parsePurchasePrice('CA$39.99')).toEqual({ amount: 39.99, currency: 'CAD' })
    expect(parsePurchasePrice('C$19.99')).toEqual({ amount: 19.99, currency: 'CAD' })
    expect(parsePurchasePrice('A$89')).toEqual({ amount: 89, currency: 'AUD' })
    expect(parsePurchasePrice('€29,99')).toEqual({ amount: 29.99, currency: 'EUR' })
    expect(parsePurchasePrice('29,99 €')).toEqual({ amount: 29.99, currency: 'EUR' })
    expect(parsePurchasePrice('1.299,00 €')).toEqual({ amount: 1299, currency: 'EUR' })
    expect(parsePurchasePrice('1 299 €')).toEqual({ amount: 1299, currency: 'EUR' })
    expect(parsePurchasePrice('£14.95')).toEqual({ amount: 14.95, currency: 'GBP' })
    expect(parsePurchasePrice('¥3,800')).toEqual({ amount: 3800, currency: 'JPY' })
    expect(parsePurchasePrice('₹1,499')).toEqual({ amount: 1499, currency: 'INR' })
    expect(parsePurchasePrice('₩25,000')).toEqual({ amount: 25000, currency: 'KRW' })
    expect(parsePurchasePrice('CHF 49.90')).toEqual({ amount: 49.9, currency: 'CHF' })
    expect(parsePurchasePrice('199 kr')).toEqual({ amount: 199, currency: 'SEK' })
    expect(parsePurchasePrice('R$ 89,90')).toEqual({ amount: 89.9, currency: 'BRL' })
    expect(parsePurchasePrice('49.99 USD')).toEqual({ amount: 49.99, currency: 'USD' })
  })

  test('disambiguates bare $ using page currency hint', () => {
    expect(parsePurchasePrice('$29.99', { defaultDollarCurrency: 'CAD' })).toEqual({
      amount: 29.99,
      currency: 'CAD',
    })
    expect(parsePurchasePrice('$29.99', { defaultDollarCurrency: 'AUD' })).toEqual({
      amount: 29.99,
      currency: 'AUD',
    })
  })

  test('parses recurring subscription billing periods', () => {
    expect(parsePurchasePrice('$15/mo')).toEqual({
      amount: 15,
      currency: 'USD',
      billingPeriod: 'month',
    })
    expect(parsePurchasePrice('$15.00 / month')).toEqual({
      amount: 15,
      currency: 'USD',
      billingPeriod: 'month',
    })
    expect(parsePurchasePrice('$120/yr')).toEqual({
      amount: 120,
      currency: 'USD',
      billingPeriod: 'year',
    })
    expect(parsePurchasePrice('€9,99 per month')).toEqual({
      amount: 9.99,
      currency: 'EUR',
      billingPeriod: 'month',
    })
    expect(parsePurchasePrice('$99 billed annually')).toEqual({
      amount: 99,
      currency: 'USD',
      billingPeriod: 'year',
    })
    expect(parsePurchasePrice('$4.99/wk')).toEqual({
      amount: 4.99,
      currency: 'USD',
      billingPeriod: 'week',
    })
  })

  test('parses price ranges as a single PurchasePrice with maxAmount', () => {
    expect(parsePurchasePrice('$20 – $50')).toEqual({
      amount: 20,
      maxAmount: 50,
      currency: 'USD',
    })
    expect(parsePurchasePrice('$20 - $50')).toEqual({
      amount: 20,
      maxAmount: 50,
      currency: 'USD',
    })
    expect(parsePurchasePrice('$20–50')).toEqual({
      amount: 20,
      maxAmount: 50,
      currency: 'USD',
    })
    expect(parsePurchasePrice('€15,00 to €30,00')).toEqual({
      amount: 15,
      maxAmount: 30,
      currency: 'EUR',
    })
    expect(parsePurchasePrice('$10 - $25/mo')).toEqual({
      amount: 10,
      maxAmount: 25,
      currency: 'USD',
      billingPeriod: 'month',
    })
  })

  test('skips zero, Free, per-unit, and discount/savings prices', () => {
    expect(parsePurchasePrice('$0')).toBeNull()
    expect(parsePurchasePrice('$0.00')).toBeNull()
    expect(parsePurchasePrice('Free')).toBeNull()
    expect(parsePurchasePrice('$0/mo')).toBeNull()
    expect(parsePurchasePrice('$0.14/oz')).toBeNull()
    expect(parsePurchasePrice('($0.14 / Fl Oz)')).toBeNull()
    expect(parsePurchasePrice('$2.50/lb')).toBeNull()
    expect(parsePurchasePrice('$0.05/count')).toBeNull()
    expect(parsePurchasePrice('$1.20/100g')).toBeNull()
    expect(parsePurchasePrice('$0.08 per sheet')).toBeNull()
    expect(parsePurchasePrice('$0.35 / each')).toBeNull()
    expect(parsePurchasePrice('Save $10')).toBeNull()
    expect(parsePurchasePrice('$15 off')).toBeNull()
    expect(parsePurchasePrice('-$20.00')).toBeNull()
  })

  test('extracts multiple Purchase Prices with offsets from mixed text while skipping per-unit and savings', () => {
    const matches = parsePurchasePricesInText('Pro $29/mo or Team $79/mo (Save $20, $0.14/oz)')
    expect(matches).toHaveLength(2)
    expect(matches[0]?.price).toEqual({ amount: 29, currency: 'USD', billingPeriod: 'month' })
    expect(matches[1]?.price).toEqual({ amount: 79, currency: 'USD', billingPeriod: 'month' })
  })

  test('parses marketplace-spaced currency prefixes and East Asian suffixes cleanly', () => {
    expect(parsePurchasePrice('US $77.01')).toEqual({ amount: 77.01, currency: 'USD' })
    expect(parsePurchasePrice('AU $89.00')).toEqual({ amount: 89, currency: 'AUD' })
    expect(parsePurchasePrice('C $45.00')).toEqual({ amount: 45, currency: 'CAD' })
    expect(parsePurchasePrice('CA $45.00')).toEqual({ amount: 45, currency: 'CAD' })
    expect(parsePurchasePrice('EUR €29,99')).toEqual({ amount: 29.99, currency: 'EUR' })
    expect(parsePurchasePrice('GBP £19.95')).toEqual({ amount: 19.95, currency: 'GBP' })
    expect(parsePurchasePrice('JPY ¥12,459')).toEqual({ amount: 12459, currency: 'JPY' })
    expect(parsePurchasePrice('CN ¥199')).toEqual({ amount: 199, currency: 'CNY' })
    expect(parsePurchasePrice('12,459円')).toEqual({ amount: 12459, currency: 'JPY' })
    expect(parsePurchasePrice('25,000원')).toEqual({ amount: 25000, currency: 'KRW' })

    // Labels before "C $" like "Plan C $29" or "USB-C $29" stay USD, not CAD
    expect(parsePurchasePrice('Plan C $29')).toEqual({ amount: 29, currency: 'USD' })
    expect(parsePurchasePrice('USB-C $29')).toEqual({ amount: 29, currency: 'USD' })
  })

  test('skips eBay-style spaced savings and coupon strings', () => {
    expect(parsePurchasePrice('Save US $222.99 (74% off)')).toBeNull()
    expect(parsePurchasePrice('Save up to US $50.00')).toBeNull()
    expect(parsePurchasePrice('You save C $15.00')).toBeNull()
    expect(parsePurchasePrice('JPY 1,004 off shipping with code SHIPDEAL30Q4')).toBeNull()
  })

  test('never lets a non-dollar defaultDollarCurrency corrupt bare $ at runtime', () => {
    expect(
      parsePurchasePrice('$77.01', { defaultDollarCurrency: 'JPY' as never })
    ).toEqual({ amount: 77.01, currency: 'USD' })
    expect(
      parsePurchasePrice('US $77.01', { defaultDollarCurrency: 'JPY' as never })
    ).toEqual({ amount: 77.01, currency: 'USD' })
  })

  test('parses single-element dual-currency equivalents cleanly with primary + alternative', () => {
    expect(parsePurchasePriceWithAlternative('US $77.01 (Approximately JPY 12,459)')).toEqual({
      price: { amount: 77.01, currency: 'USD' },
      alternativePrice: { amount: 12459, currency: 'JPY' },
      isApproxHint: false,
    })

    expect(parsePurchasePriceWithAlternative('€49.99 (≈ $54.30)')).toEqual({
      price: { amount: 49.99, currency: 'EUR' },
      alternativePrice: { amount: 54.3, currency: 'USD' },
      isApproxHint: false,
    })

    expect(parsePurchasePriceWithAlternative('US $77.01 ~ JPY 12,459')).toEqual({
      price: { amount: 77.01, currency: 'USD' },
      alternativePrice: { amount: 12459, currency: 'JPY' },
      isApproxHint: false,
    })

    // Reverse order when approx comes first -> canonical non-approx becomes primary
    expect(parsePurchasePriceWithAlternative('Approx. JPY 12,459 / US $77.01')).toEqual({
      price: { amount: 77.01, currency: 'USD' },
      alternativePrice: { amount: 12459, currency: 'JPY' },
      isApproxHint: false,
    })

    // Unrelated two-currency string (e.g. price + shipping) is NOT falsely paired
    expect(parsePurchasePriceWithAlternative('US $77.01 + JPY 1,004 shipping')).toBeNull()
  })

  test('rejects abbreviated macro/salary multipliers and shipping-threshold promos while preserving real perks', () => {
    expect(parsePurchasePrice('$10M')).toBeNull()
    expect(parsePurchasePrice('$2.5B')).toBeNull()
    expect(parsePurchasePrice('$150k')).toBeNull()
    expect(parsePurchasePrice('$150k/yr')).toBeNull()
    expect(parsePurchasePrice('$5 million')).toBeNull()
    expect(parsePurchasePrice('$1.2 billion')).toBeNull()
    expect(parsePurchasePrice('Free shipping on orders over $35')).toBeNull()
    expect(parsePurchasePrice('Spend $25 more for free shipping')).toBeNull()
    expect(parsePurchasePrice('Minimum order $20')).toBeNull()
    expect(parsePurchasePrice('$15 credit')).toBeNull()
    expect(parsePurchasePrice('–$20.00')).toBeNull()
    // English words matching 3-letter ISO codes must never falsely match
    expect(parsePurchasePrice('Try 3 months')).toBeNull()
    expect(parsePurchasePrice('Pen 5 pack')).toBeNull()

    // Real prices alongside delivery/return/trial perks still parse cleanly
    expect(parsePurchasePrice('$29.99 · Free delivery')).toEqual({ amount: 29.99, currency: 'USD' })
    expect(parsePurchasePrice('$15/mo Free trial')).toEqual({
      amount: 15,
      currency: 'USD',
      billingPeriod: 'month',
    })
  })

  test('handles 3-decimal sub-unit numbers, Indian lakhs, Swiss apostrophes, Rs., and fullwidth dollar', () => {
    expect(parsePurchasePrice('$0.999')).toEqual({ amount: 0.999, currency: 'USD' })
    expect(parsePurchasePrice('€0,500')).toEqual({ amount: 0.5, currency: 'EUR' })
    expect(parsePurchasePrice('₹1,25,000')).toEqual({ amount: 125000, currency: 'INR' })
    expect(parsePurchasePrice('Rs. 1,499')).toEqual({ amount: 1499, currency: 'INR' })
    expect(parsePurchasePrice("CHF 1'299.00")).toEqual({ amount: 1299, currency: 'CHF' })
    expect(parsePurchasePrice('＄29.99')).toEqual({ amount: 29.99, currency: 'USD' })
  })

  test('skips unwrapped mid-sentence prose while preserving benign suffixes and flagging surrounding text for replace safety', () => {
    // Unwrapped prose sentences with trailing non-perk words are skipped cleanly
    expect(
      parsePurchasePrice('Pay in 4 interest-free payments of $72.25 with Klarna or Afterpay.')
    ).toBeNull()
    expect(parsePurchasePrice('We wrote about budgets like $45.00 in passing.')).toBeNull()

    // Dedicated price elements with benign tax/perk/discount suffixes still parse cleanly
    expect(parsePurchasePrice('$29.99 + tax')).toEqual({ amount: 29.99, currency: 'USD' })
    expect(parsePurchasePrice('€29,99 (excl. VAT)')).toEqual({ amount: 29.99, currency: 'EUR' })
    expect(parsePurchasePrice('1,980円 (税込)')).toEqual({ amount: 1980, currency: 'JPY' })
    expect(parsePurchasePrice('$29.99 (20% off)')).toEqual({ amount: 29.99, currency: 'USD' })

    // Price at the end of a label/sentence parses for inline annotation, and sets hasSurroundingText
    // so replace mode never erases the surrounding words
    expect(parsePurchasePriceWithAlternative('Pay in 4 interest-free payments of $72.25')).toEqual({
      price: { amount: 72.25, currency: 'USD' },
      isApproxHint: false,
      hasSurroundingText: true,
    })
    expect(parsePurchasePriceWithAlternative('$72.25')).toEqual({
      price: { amount: 72.25, currency: 'USD' },
      isApproxHint: false,
    })
  })
})
