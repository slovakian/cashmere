import { describe, expect, test } from 'bun:test'
import { DEFAULT_SETTINGS, normalizeSettings, resolvePageActivation } from '../src/settings.ts'
import { calculateTimeCost, formatCostAnnotation } from '../src/time-cost.ts'
import type { CashmereSettings } from '../src/types.ts'

const settingsWithWage = (overrides: Partial<CashmereSettings> = {}): CashmereSettings => ({
  ...DEFAULT_SETTINGS,
  effectiveWage: 30,
  homeCurrency: 'USD',
  ...overrides,
})

describe('Time Cost calculation and formatting', () => {
  test('stays silent when Effective Wage is unset or non-positive', () => {
    expect(
      calculateTimeCost({ amount: 29.99, currency: 'USD' }, DEFAULT_SETTINGS)
    ).toBeNull()
    expect(
      calculateTimeCost({ amount: 29.99, currency: 'USD' }, settingsWithWage({ effectiveWage: 0 }))
    ).toBeNull()
  })

  test('formats hours & minutes cleanly by default', () => {
    const s = settingsWithWage({ effectiveWage: 19.56 })
    // 29.99 / 19.56 = 1.53323h = 1h 32m
    const tc = calculateTimeCost({ amount: 29.99, currency: 'USD' }, s)
    expect(tc?.formatted).toBe('1h 32m')

    const s30 = settingsWithWage({ effectiveWage: 30 })
    expect(calculateTimeCost({ amount: 22.5, currency: 'USD' }, s30)?.formatted).toBe('45m')
    expect(calculateTimeCost({ amount: 30, currency: 'USD' }, s30)?.formatted).toBe('1h')
    expect(calculateTimeCost({ amount: 1440, currency: 'USD' }, s30)?.formatted).toBe('48h')
  })

  test('hides sub-1-minute Time Costs by default, and allows enabling or custom threshold', () => {
    const s = settingsWithWage({ effectiveWage: 60 }) // $1 = 1m
    expect(calculateTimeCost({ amount: 0.5, currency: 'USD' }, s)).toBeNull()
    expect(calculateTimeCost({ amount: 1, currency: 'USD' }, s)?.formatted).toBe('1m')

    const showSubMinute = settingsWithWage({
      effectiveWage: 60,
      showUnderOneMinute: true,
    })
    expect(calculateTimeCost({ amount: 0.5, currency: 'USD' }, showSubMinute)?.formatted).toBe('<1m')

    const customThreshold = settingsWithWage({
      effectiveWage: 60,
      minMinutesThreshold: 15,
    })
    expect(calculateTimeCost({ amount: 10, currency: 'USD' }, customThreshold)).toBeNull()
    expect(calculateTimeCost({ amount: 15, currency: 'USD' }, customThreshold)?.formatted).toBe('15m')
  })

  test('supports decimal hours format', () => {
    const s = settingsWithWage({ effectiveWage: 30, timeFormat: 'decimal_hours' })
    expect(calculateTimeCost({ amount: 45, currency: 'USD' }, s)?.formatted).toBe('1.5h')
    expect(calculateTimeCost({ amount: 60, currency: 'USD' }, s)?.formatted).toBe('2h')
    expect(calculateTimeCost({ amount: 15, currency: 'USD' }, s)?.formatted).toBe('0.5h')
  })

  test('supports unambiguous workdays formatting for large purchases when enabled', () => {
    const s = settingsWithWage({
      effectiveWage: 25,
      useWorkdays: true,
      hoursPerWorkday: 8,
    })
    // $200 / $25 = 8h = 1 workday
    expect(calculateTimeCost({ amount: 200, currency: 'USD' }, s)?.formatted).toBe('1 workday')
    // $250 / $25 = 10h = 1 workday 2h
    expect(calculateTimeCost({ amount: 250, currency: 'USD' }, s)?.formatted).toBe('1 workday 2h')
    // $400 / $25 = 16h = 2 workdays
    expect(calculateTimeCost({ amount: 400, currency: 'USD' }, s)?.formatted).toBe('2 workdays')
    // Below 1 workday falls back to regular hours & minutes
    expect(calculateTimeCost({ amount: 100, currency: 'USD' }, s)?.formatted).toBe('4h')

    // Decimal hours + workdays
    const dec = settingsWithWage({
      effectiveWage: 25,
      timeFormat: 'decimal_hours',
      useWorkdays: true,
      hoursPerWorkday: 8,
    })
    expect(calculateTimeCost({ amount: 300, currency: 'USD' }, dec)?.formatted).toBe('1.5 workdays')
  })

  test('preserves recurring subscription billing periods', () => {
    const s = settingsWithWage({ effectiveWage: 30 })
    expect(
      calculateTimeCost({ amount: 15, currency: 'USD', billingPeriod: 'month' }, s)?.formatted
    ).toBe('30m/mo')
    expect(
      calculateTimeCost({ amount: 120, currency: 'USD', billingPeriod: 'year' }, s)?.formatted
    ).toBe('4h/yr')
    expect(
      calculateTimeCost({ amount: 7.5, currency: 'USD', billingPeriod: 'week' }, s)?.formatted
    ).toBe('15m/wk')
  })

  test('renders price ranges cleanly at the end', () => {
    const s = settingsWithWage({ effectiveWage: 30 })
    // $20 = 40m, $50 = 1h 40m
    expect(
      calculateTimeCost({ amount: 20, maxAmount: 50, currency: 'USD' }, s)?.formatted
    ).toBe('40m–1h 40m')
    // Recurring range keeps period once at end
    expect(
      calculateTimeCost(
        { amount: 20, maxAmount: 50, currency: 'USD', billingPeriod: 'month' },
        s
      )?.formatted
    ).toBe('40m–1h 40m/mo')
    // When min and max format identically, collapses to single value
    expect(
      calculateTimeCost({ amount: 30, maxAmount: 30.1, currency: 'USD' }, s)?.formatted
    ).toBe('1h')
  })

  test('converts foreign currencies when enabled and skips when home-currency-only', () => {
    const allowForeign = settingsWithWage({
      effectiveWage: 30,
      homeCurrency: 'USD',
      convertForeignCurrencies: true,
    })
    const tc = calculateTimeCost({ amount: 30, currency: 'EUR' }, allowForeign)
    expect(tc).not.toBeNull()
    expect(tc!.minutes).toBeGreaterThan(55)

    const homeOnly = settingsWithWage({
      effectiveWage: 30,
      homeCurrency: 'USD',
      convertForeignCurrencies: false,
    })
    expect(calculateTimeCost({ amount: 30, currency: 'EUR' }, homeOnly)).toBeNull()
  })

  test('formats inline vs standalone Cost Annotation text', () => {
    const s = settingsWithWage({ effectiveWage: 30 })
    const tc = calculateTimeCost({ amount: 45, currency: 'USD' }, s)!
    expect(formatCostAnnotation(tc, 'inline', 'subtle')).toBe('(1h 30m)')
    expect(formatCostAnnotation(tc, 'inline', 'pill')).toBe('1h 30m')
    expect(formatCostAnnotation(tc, 'floating', 'pill')).toBe('1h 30m')
    expect(formatCostAnnotation(tc, 'replace', 'subtle')).toBe('1h 30m')
    expect(formatCostAnnotation(tc, 'hover', 'subtle')).toBe('1h 30m')
  })
})

describe('settings normalization and activation rules', () => {
  test('defaults to asleep (effectiveWage null) and sensible UX defaults', () => {
    expect(DEFAULT_SETTINGS.effectiveWage).toBeNull()
    expect(DEFAULT_SETTINGS.enabled).toBe(true)
    expect(DEFAULT_SETTINGS.displayMode).toBe('inline')
    expect(DEFAULT_SETTINGS.tightSpaceBehavior).toBe('hover')
    expect(DEFAULT_SETTINGS.visualStyle).toBe('subtle')
    expect(DEFAULT_SETTINGS.timeFormat).toBe('hours_minutes')
    expect(DEFAULT_SETTINGS.useWorkdays).toBe(false)
    expect(DEFAULT_SETTINGS.hoursPerWorkday).toBe(8)
    expect(DEFAULT_SETTINGS.showUnderOneMinute).toBe(false)
    expect(DEFAULT_SETTINGS.minMinutesThreshold).toBe(1)
    expect(DEFAULT_SETTINGS.convertForeignCurrencies).toBe(true)
  })

  test('normalizes partial/corrupt storage payloads safely', () => {
    const clean = normalizeSettings({
      effectiveWage: -5,
      homeCurrency: 'INVALID',
      tightSpaceBehavior: 'invalid-mode',
      hoursPerWorkday: 0,
      siteOverrides: { 'WWW.Amazon.com': 'force_on', 'bad.com': 'bogus' as never },
    })
    expect(clean.effectiveWage).toBeNull()
    expect(clean.homeCurrency).toBe('USD')
    expect(clean.tightSpaceBehavior).toBe('hover')
    expect(clean.hoursPerWorkday).toBe(8)
    expect(clean.siteOverrides['amazon.com']).toBe('force_on')
    expect(clean.siteOverrides['bad.com']).toBeUndefined()

    expect(normalizeSettings({ tightSpaceBehavior: 'floating' }).tightSpaceBehavior).toBe(
      'floating'
    )
    expect(normalizeSettings({ tightSpaceBehavior: 'hide' }).tightSpaceBehavior).toBe('hide')
  })

  test('resolves page activation honoring wage-set, global toggle, Site Override, and auto detection', () => {
    // Never active without wage
    expect(
      resolvePageActivation(DEFAULT_SETTINGS, 'amazon.com', true)
    ).toBe(false)

    const s = settingsWithWage({
      siteOverrides: {
        'news.ycombinator.com': 'force_on',
        'amazon.com': 'force_off',
      },
    })
    // Global disabled overrides everything
    expect(resolvePageActivation({ ...s, enabled: false }, 'news.ycombinator.com', true)).toBe(false)
    // Force off suppresses detected commerce page
    expect(resolvePageActivation(s, 'www.amazon.com', true)).toBe(false)
    // Force on enables non-commerce page
    expect(resolvePageActivation(s, 'news.ycombinator.com', false)).toBe(true)
    // Auto defers to classifier
    expect(resolvePageActivation(s, 'store.example.com', true)).toBe(true)
    expect(resolvePageActivation(s, 'bank.example.com', false)).toBe(false)
  })
})
