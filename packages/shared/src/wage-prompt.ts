/**
 * Canonical Wage Prompt shared by both the Cashmere browser extension and website.
 * Kept in @cashmere/shared so both surfaces never drift.
 */
export const WAGE_PROMPT = `Help me calculate my true after-tax, all-in hourly Effective Wage to enter into Cashmere.

Please interview me 1–2 easy questions at a time (don't dump a big form on me at once). Walk me through:
1. My pay structure (hourly, salaried, freelance, or variable) and my currency.
2. My taxes — either my actual take-home pay per paycheck/year, or my country/state/local tax jurisdiction (federal, state/provincial, local, and payroll taxes) so you can estimate my net take-home pay accurately.
3. My real working hours — including typical salaried overtime, actual working weeks per year after PTO, sick leave, and holidays, plus any unpaid prep/work time.
4. Optional work-related costs — commuting time/costs, transit/parking, required gear, or work expenses I want factored in.

Once you have enough to calculate it, give me:
- One clear final hourly Effective Wage number (in my currency) ready to paste into Cashmere
- A short, transparent 4–6 line breakdown showing how you got there.`
