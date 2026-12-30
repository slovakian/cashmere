import { describe, expect, test } from 'bun:test'
import { WAGE_PROMPT } from '../src/wage-prompt.ts'

describe('canonical Wage Prompt', () => {
  test('instructs AI to interview 1-2 questions at a time and wait before calculating', () => {
    expect(WAGE_PROMPT).toContain('Effective Wage')
    expect(WAGE_PROMPT).toMatch(/1[–-]2\s+.*questions at a time/i)
    expect(WAGE_PROMPT).toMatch(/wait for my reply/i)
    expect(WAGE_PROMPT).toMatch(/hourly/i)
  })

  test('covers diverse income streams, cross-currency, taxes, hours, costs, and zero-work proxies', () => {
    // Multiple/irregular income streams + non-cash exclusions + Cashmere currency
    expect(WAGE_PROMPT).toMatch(/side gigs|extra jobs/i)
    expect(WAGE_PROMPT).toMatch(/bonuses|13th-month|tips|RSUs/i)
    expect(WAGE_PROMPT).toMatch(/illiquid|CTC|retained business profit/i)
    expect(WAGE_PROMPT).toMatch(/currency I shop in for Cashmere/i)
    expect(WAGE_PROMPT).toMatch(/passive\/unearned/i)

    // Taxes, pay frequency, joint filing, voluntary savings vs mandatory deductions, pre-tax business costs
    expect(WAGE_PROMPT).toMatch(/tax/i)
    expect(WAGE_PROMPT).toMatch(/biweekly\s*=\s*26/i)
    expect(WAGE_PROMPT).toMatch(/spouse income/i)
    expect(WAGE_PROMPT).toMatch(/401\(k\)|optional pension/i)
    expect(WAGE_PROMPT).toMatch(/self-employment/i)
    expect(WAGE_PROMPT).toMatch(/student-loan/i)

    // Real annual hours & paid vs unpaid PTO + work/commute costs without double-subtraction
    expect(WAGE_PROMPT).toMatch(/PTO|holidays|overtime/i)
    expect(WAGE_PROMPT).toMatch(/unpaid time off/i)
    expect(WAGE_PROMPT).toMatch(/non-billable|waiting time|seasonal/i)
    expect(WAGE_PROMPT).toMatch(/commute|expenses/i)
    expect(WAGE_PROMPT).toMatch(/never subtract any expense twice/i)

    // Zero-hour / $0-pay safe positive proxy handling
    expect(WAGE_PROMPT).toMatch(/never output 0 or divide by zero/i)
    expect(WAGE_PROMPT).toMatch(/proxy/i)
  })

  test('enforces bottom-up math verification before outputting final pasteable wage', () => {
    const netDivIdx = WAGE_PROMPT.indexOf('Net ÷ Hours')
    const finalWageIdx = WAGE_PROMPT.indexOf('ONE bold final hourly Effective Wage')
    expect(netDivIdx).toBeGreaterThan(-1)
    expect(finalWageIdx).toBeGreaterThan(netDivIdx)
    expect(WAGE_PROMPT).toMatch(/do NOT state the final wage until step 6/i)
    expect(WAGE_PROMPT).toMatch(/Wage × Hours ≈ Net/i)
  })
})
