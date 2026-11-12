import { COUNTRIES } from "@wagesav3/ppp";

function buildSupportedCurrencyCodes(): string[] {
	const set = new Set<string>();

	for (const c of Object.values(COUNTRIES)) {
		set.add(c.currency);
	}

	return [...set].sort((a, b) => a.localeCompare(b));
}

/** Distinct ISO 4217 codes from the PPP country dataset (sorted). */
export const SUPPORTED_CURRENCY_CODES = buildSupportedCurrencyCodes();

export function isSupportedCurrency(code: string): boolean {
	return SUPPORTED_CURRENCY_CODES.includes(code);
}
