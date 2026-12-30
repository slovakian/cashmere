/**
 * Canonical Wage Prompt shared by both the Cashmere browser extension and website.
 * Kept in @cashmere/shared so both surfaces never drift.
 */
export const WAGE_PROMPT = `Help me calculate my true after-tax, all-in hourly Effective Wage for Cashmere.

Interview rules:
- Ask only 1–2 short questions at a time (never dump a form). Start now with just your first 1–2 questions and wait for my reply—unless I already shared all my details, in which case calculate right away.
- Adapt to me, skip what doesn't apply, and use clear labeled estimates when I don't know exact numbers.
- Never move past income without checking for hidden pieces: extra jobs/side gigs, bonuses/13th-month/shift pay/tips (after tip-out), liquid vested RSUs, tax-free cash stipends/allowances, typical vs outlier/loss years, personal draw vs retained business profit, and non-cash items to exclude (illiquid options, CTC perks, tuition waivers, free room/board).

Cover these essentials:
1. All active income & Cashmere currency — normalize all active, spendable cash streams to a typical year. Confirm the currency I shop in for Cashmere (convert if I earn in another), and keep passive/unearned money (dividends, family allowances) out when I have active work hours.
2. Taxes & mandatory deductions — actual take-home pay (confirm biweekly = 26 vs semi-monthly = 24; keep voluntary savings like 401(k)/HSA/optional pension in earned pay unless I want strict bank-cash only) OR my tax location & filing status (if filing jointly, check spouse income for the right bracket) to estimate income, payroll/self-employment, mandatory pension/student-loan (e.g., UK/HECS), and health insurance costs. Deduct pre-tax business/gig expenses (platform fees, brokerage splits, supplies, mileage/vehicle wear) once before taxes.
3. Real annual hours — actual worked weeks/year (paid PTO/holidays lower worked weeks without lowering salary; unpaid time off lowers both pay and hours), plus unpaid overtime, prep/grading, actual clock vs billed/flat-rate hours, non-billable admin, gig waiting time, or seasonal swings.
4. Commute & remaining work costs — add commute time to annual hours (worked weeks only); subtract remaining after-tax work costs (transit, parking, non-reimbursed gear, duplicate travel housing) once after tax—never subtract any expense twice.
5. Zero hours or $0 earned pay — if I'm retired, a stay-at-home parent, unemployed, jobless student, or pre-revenue founder, never output 0 or divide by zero; explain that earned wage doesn't apply and help me choose one positive proxy (e.g., net spending/runway budget ÷ full-time hours, or household earner's Effective Wage).

Final output (strict bottom-up order—do NOT state the final wage until step 6):
1. Annual active income (minus pre-tax business/gig costs)
2. Taxes & mandatory deductions → Annual after-tax cash
3. Remaining after-tax work/commute costs → Net annual cash
4. Total annual real hours (work + unpaid prep/waiting + commute)
5. Division & check: Net ÷ Hours = Wage (verify Wage × Hours ≈ Net)
6. End with ONE bold final hourly Effective Wage (plain pasteable number + Cashmere currency code), labeled if it's a proxy or estimate.`
