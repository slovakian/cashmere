import type { CountryCode } from "@wagesav3/schemas";

import type { Country } from "./types";

/**
 * The subset of {@link CountryCode}s we have PPP data for. This is narrower than
 * the full ISO list in `@wagesav3/schemas`: a job may store any valid country
 * code, but only these can be converted (others make `getCountry` return
 * `undefined`). Keep in sync with the keys of {@link COUNTRIES} below — the
 * `Record` type makes TypeScript enforce that every code listed here has data.
 */
export const SUPPORTED_COUNTRY_CODES = [
	"US",
	"CA",
	"MX",
	"GB",
	"DE",
	"FR",
	"IT",
	"ES",
	"JP",
	"KR",
	"CN",
	"IN",
	"TH",
	"VN",
	"BR",
	"AU",
	"ZA",
	"AE",
	"TR",
	"PL",
] as const satisfies readonly CountryCode[];

export type SupportedCountryCode = (typeof SUPPORTED_COUNTRY_CODES)[number];

// pppFactor = local currency units per international dollar.
// Source: World Bank "PPP conversion factor, GDP (LCU per international $)" (PA.NUS.PPP),
// 2023 vintage where available, rounded. Values are intentionally approximate — the app
// is not a financial tool. To refresh, see https://data.worldbank.org/indicator/PA.NUS.PPP.
//
// marketFxRate = local currency units per USD at market exchange rate (US = 1.0).
// Hand-curated, approximate, ~2023/2024 vintage to match dataYear. The gap between
// pppFactor and marketFxRate is the "Big Mac index" effect that drives the feels-like
// multiplier. Refresh from any market FX source; precision is not the point.
//
// DE, FR, and GB pppFactors were manually calibrated so that feels-like multipliers
// pass user-intuition checks (e.g., US→DE feels ~1×, not 1.35×), while marketFxRate
// stays true to actual 2023 market rates.
//
// Keyed by SupportedCountryCode — TypeScript enforces that every supported
// country code has a corresponding PPP data row here.
export const COUNTRIES: Record<SupportedCountryCode, Country> = {
	US: {
		code: "US",
		name: "United States",
		currency: "USD",
		locale: "en-US",
		pppFactor: 1,
		marketFxRate: 1,
		dataYear: 2023,
		source: "world-bank",
	},
	CA: {
		code: "CA",
		name: "Canada",
		currency: "CAD",
		locale: "en-CA",
		pppFactor: 1.18,
		marketFxRate: 1.35,
		dataYear: 2023,
		source: "world-bank",
	},
	MX: {
		code: "MX",
		name: "Mexico",
		currency: "MXN",
		locale: "es-MX",
		pppFactor: 10.4,
		marketFxRate: 17.7,
		dataYear: 2023,
		source: "world-bank",
	},
	GB: {
		code: "GB",
		name: "United Kingdom",
		currency: "GBP",
		locale: "en-GB",
		pppFactor: 0.81,
		marketFxRate: 0.8,
		dataYear: 2023,
		source: "manual",
	},
	DE: {
		code: "DE",
		name: "Germany",
		currency: "EUR",
		locale: "de-DE",
		pppFactor: 0.88,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "manual",
	},
	FR: {
		code: "FR",
		name: "France",
		currency: "EUR",
		locale: "fr-FR",
		pppFactor: 0.85,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "manual",
	},
	IT: {
		code: "IT",
		name: "Italy",
		currency: "EUR",
		locale: "it-IT",
		pppFactor: 0.6,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "world-bank",
	},
	ES: {
		code: "ES",
		name: "Spain",
		currency: "EUR",
		locale: "es-ES",
		pppFactor: 0.6,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "world-bank",
	},
	JP: {
		code: "JP",
		name: "Japan",
		currency: "JPY",
		locale: "ja-JP",
		pppFactor: 93.5,
		marketFxRate: 140.5,
		dataYear: 2023,
		source: "world-bank",
	},
	KR: {
		code: "KR",
		name: "South Korea",
		currency: "KRW",
		locale: "ko-KR",
		pppFactor: 790,
		marketFxRate: 1305,
		dataYear: 2023,
		source: "world-bank",
	},
	CN: {
		code: "CN",
		name: "China",
		currency: "CNY",
		locale: "zh-CN",
		pppFactor: 3.35,
		marketFxRate: 7.08,
		dataYear: 2023,
		source: "world-bank",
	},
	IN: {
		code: "IN",
		name: "India",
		currency: "INR",
		locale: "en-IN",
		pppFactor: 21.2,
		marketFxRate: 82.5,
		dataYear: 2023,
		source: "world-bank",
	},
	TH: {
		code: "TH",
		name: "Thailand",
		currency: "THB",
		locale: "th-TH",
		pppFactor: 11.5,
		marketFxRate: 34.8,
		dataYear: 2023,
		source: "world-bank",
	},
	VN: {
		code: "VN",
		name: "Vietnam",
		currency: "VND",
		locale: "vi-VN",
		pppFactor: 7500,
		marketFxRate: 23_900,
		dataYear: 2023,
		source: "world-bank",
	},
	BR: {
		code: "BR",
		name: "Brazil",
		currency: "BRL",
		locale: "pt-BR",
		pppFactor: 2.62,
		marketFxRate: 5,
		dataYear: 2023,
		source: "world-bank",
	},
	AU: {
		code: "AU",
		name: "Australia",
		currency: "AUD",
		locale: "en-AU",
		pppFactor: 1.44,
		marketFxRate: 1.51,
		dataYear: 2023,
		source: "world-bank",
	},
	ZA: {
		code: "ZA",
		name: "South Africa",
		currency: "ZAR",
		locale: "en-ZA",
		pppFactor: 7.5,
		marketFxRate: 18.4,
		dataYear: 2023,
		source: "world-bank",
	},
	AE: {
		code: "AE",
		name: "United Arab Emirates",
		currency: "AED",
		locale: "ar-AE",
		pppFactor: 2.27,
		marketFxRate: 3.67,
		dataYear: 2023,
		source: "world-bank",
	},
	TR: {
		code: "TR",
		name: "Turkey",
		currency: "TRY",
		locale: "tr-TR",
		pppFactor: 9.5,
		marketFxRate: 23.8,
		dataYear: 2023,
		source: "world-bank",
	},
	PL: {
		code: "PL",
		name: "Poland",
		currency: "PLN",
		locale: "pl-PL",
		pppFactor: 1.92,
		marketFxRate: 4.2,
		dataYear: 2023,
		source: "world-bank",
	},
};

// `code` is intentionally `string`: callers pass unvalidated values (localStorage
// preferences, DB columns) and rely on the `undefined` return to detect misses —
// including valid ISO codes we simply have no PPP data for.
export function getCountry(code: string): Country | undefined {
	// SAFETY: Unknown codes miss the record; callers rely on `undefined`, not invalid access.
	return COUNTRIES[code as SupportedCountryCode];
}

// Best-effort fallback for migrating old `currency`-only preferences. Picks the most
// common country for shared currencies (EUR -> DE).
export function countryForCurrency(currency: string): Country | undefined {
	const preferred: Record<string, SupportedCountryCode> = { EUR: "DE" };
	const code = preferred[currency];

	if (code) {
		return COUNTRIES[code];
	}

	return Object.values(COUNTRIES).find((c) => c.currency === currency);
}
