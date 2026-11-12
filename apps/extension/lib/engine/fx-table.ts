/**
 * Bundled foreign-exchange table (§6.13). Rates are **units per 1 USD** (the pivot),
 * so any pair converts through USD. There are NO live network calls — staleness is
 * accepted by design and mitigated by the `asOf` stamp plus user overrides.
 *
 * Source: approximate mid-market rates. Refresh by editing this constant in a normal
 * extension release and bumping `asOf`. This is a motivational tool, not a forex
 * terminal (PRODUCT.md: out of scope — financial-grade accuracy).
 */
export interface FxRateMap {
	/** ISO date the rates were captured, `YYYY-MM-DD`. */
	asOf: string;
	/** The pivot currency. Always USD in v1. */
	base: string;
	/** ISO code → units of that currency per 1 unit of `base`. */
	rates: Record<string, number>;
}

export interface ConvertOptions {
	/** When false, foreign prices are not converted (caller skips them). Default true. */
	convertForeign?: boolean;
}

export const BUNDLED_FX: FxRateMap = {
	asOf: "2026-05-01",
	base: "USD",
	rates: {
		USD: 1,
		EUR: 0.92,
		GBP: 0.79,
		JPY: 156,
		CNY: 7.24,
		CAD: 1.37,
		AUD: 1.51,
		NZD: 1.64,
		CHF: 0.9,
		SEK: 10.6,
		NOK: 10.8,
		DKK: 6.86,
		PLN: 3.95,
		CZK: 23.1,
		HUF: 358,
		INR: 83.4,
		SGD: 1.35,
		HKD: 7.81,
		KRW: 1370,
		BRL: 5.12,
		MXN: 17,
		ZAR: 18.4,
		TRY: 32.2,
		RUB: 91.5,
		AED: 3.67,
		SAR: 3.75,
		THB: 36.3,
		IDR: 16_100,
		VND: 25_400,
		PHP: 58.1,
		BHD: 0.376,
		KWD: 0.307,
		OMR: 0.385,
	},
};

/**
 * Convert `amount` from one currency to another by pivoting through the table base.
 * Pure given a rate map. Returns null when conversion can't or shouldn't happen:
 * a missing rate, or a foreign price while `convertForeign` is off.
 */
export function convert(
	amount: number,
	from: string,
	to: string,
	table: FxRateMap,
	opts: ConvertOptions = {}
): number | null {
	if (from === to) {
		return amount;
	}

	if (opts.convertForeign === false) {
		return null;
	}

	const fromRate = table.rates[from];
	const toRate = table.rates[to];

	if (fromRate == null || toRate == null || fromRate <= 0 || toRate <= 0) {
		return null;
	}

	const inBase = amount / fromRate;

	return inBase * toRate;
}

/** Layer user rate overrides on top of a base table without mutating the base (§6.13). */
export function mergeFxOverrides(
	base: FxRateMap,
	overrides: Record<string, number>
): FxRateMap {
	return {
		asOf: base.asOf,
		base: base.base,
		rates: { ...base.rates, ...overrides },
	};
}
