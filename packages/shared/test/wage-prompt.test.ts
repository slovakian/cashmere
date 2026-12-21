import { describe, expect, test } from 'bun:test'
import { WAGE_PROMPT } from '../src/wage-prompt.ts'

describe('canonical Wage Prompt', () => {
  test('instructs AI to interview 1-2 questions at a time and cover taxes + real hours + final Effective Wage', () => {
    expect(WAGE_PROMPT).toContain('Effective Wage')
    expect(WAGE_PROMPT).toMatch(/1[–-]2\s+.*questions at a time/i)
    expect(WAGE_PROMPT).toMatch(/tax/i)
    expect(WAGE_PROMPT).toMatch(/PTO|holidays|overtime/i)
    expect(WAGE_PROMPT).toMatch(/commute|expenses/i)
    expect(WAGE_PROMPT).toMatch(/hourly/i)
  })
})
