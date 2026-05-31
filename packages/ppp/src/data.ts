import type { CountryCode } from "@wageslav3/schemas";

import type { Country } from "./types";

/**
 * The subset of {@link CountryCode}s we have PPP data for. This is narrower than
 * the full ISO list in `@wageslav3/schemas`: a job may store any valid country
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
// Keyed by SupportedCountryCode — TypeScript enforces that every supported
// country code has a corresponding PPP data row here.
export const COUNTRIES: Record<SupportedCountryCode, Country> = {
	US: {
		code: "US",
		name: "United States",
		currency: "USD",
		locale: "en-US",
		pppFactor: 1.0,
		marketFxRate: 1.0,
		dataYear: 2023,
		source: "world-bank",
	},
	CA: {
		code: "CA",
		name: "Canada",
		currency: "CAD",
		locale: "en-CA",
		pppFactor: 1.21,
		marketFxRate: 1.36,
		dataYear: 2023,
		source: "world-bank",
	},
	MX: {
		code: "MX",
		name: "Mexico",
		currency: "MXN",
		locale: "es-MX",
		pppFactor: 9.95,
		marketFxRate: 17.0,
		dataYear: 2023,
		source: "world-bank",
	},
	GB: {
		code: "GB",
		name: "United Kingdom",
		currency: "GBP",
		locale: "en-GB",
		pppFactor: 0.69,
		marketFxRate: 0.79,
		dataYear: 2023,
		source: "world-bank",
	},
	DE: {
		code: "DE",
		name: "Germany",
		currency: "EUR",
		locale: "de-DE",
		pppFactor: 0.74,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "world-bank",
	},
	FR: {
		code: "FR",
		name: "France",
		currency: "EUR",
		locale: "fr-FR",
		pppFactor: 0.74,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "world-bank",
	},
	IT: {
		code: "IT",
		name: "Italy",
		currency: "EUR",
		locale: "it-IT",
		pppFactor: 0.66,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "world-bank",
	},
	ES: {
		code: "ES",
		name: "Spain",
		currency: "EUR",
		locale: "es-ES",
		pppFactor: 0.62,
		marketFxRate: 0.92,
		dataYear: 2023,
		source: "world-bank",
	},
	JP: {
		code: "JP",
		name: "Japan",
		currency: "JPY",
		locale: "ja-JP",
		pppFactor: 102.0,
		marketFxRate: 150.0,
		dataYear: 2023,
		source: "world-bank",
	},
	KR: {
		code: "KR",
		name: "South Korea",
		currency: "KRW",
		locale: "ko-KR",
		pppFactor: 873.0,
		marketFxRate: 1330.0,
		dataYear: 2023,
		source: "world-bank",
	},
	CN: {
		code: "CN",
		name: "China",
		currency: "CNY",
		locale: "zh-CN",
		pppFactor: 4.19,
		marketFxRate: 7.2,
		dataYear: 2023,
		source: "world-bank",
	},
	IN: {
		code: "IN",
		name: "India",
		currency: "INR",
		locale: "en-IN",
		pppFactor: 22.9,
		marketFxRate: 83.0,
		dataYear: 2023,
		source: "world-bank",
	},
	TH: {
		code: "TH",
		name: "Thailand",
		currency: "THB",
		locale: "th-TH",
		pppFactor: 13.5,
		marketFxRate: 36.0,
		dataYear: 2023,
		source: "world-bank",
	},
	VN: {
		code: "VN",
		name: "Vietnam",
		currency: "VND",
		locale: "vi-VN",
		pppFactor: 7900.0,
		marketFxRate: 24500.0,
		dataYear: 2023,
		source: "world-bank",
	},
	BR: {
		code: "BR",
		name: "Brazil",
		currency: "BRL",
		locale: "pt-BR",
		pppFactor: 2.34,
		marketFxRate: 5.0,
		dataYear: 2023,
		source: "world-bank",
	},
	AU: {
		code: "AU",
		name: "Australia",
		currency: "AUD",
		locale: "en-AU",
		pppFactor: 1.45,
		marketFxRate: 1.52,
		dataYear: 2023,
		source: "world-bank",
	},
	ZA: {
		code: "ZA",
		name: "South Africa",
		currency: "ZAR",
		locale: "en-ZA",
		pppFactor: 7.4,
		marketFxRate: 18.5,
		dataYear: 2023,
		source: "world-bank",
	},
	AE: {
		code: "AE",
		name: "United Arab Emirates",
		currency: "AED",
		locale: "ar-AE",
		pppFactor: 2.0,
		marketFxRate: 3.67,
		dataYear: 2023,
		source: "world-bank",
	},
	TR: {
		code: "TR",
		name: "Turkey",
		currency: "TRY",
		locale: "tr-TR",
		pppFactor: 8.5,
		marketFxRate: 32.0,
		dataYear: 2023,
		source: "world-bank",
	},
	PL: {
		code: "PL",
		name: "Poland",
		currency: "PLN",
		locale: "pl-PL",
		pppFactor: 1.84,
		marketFxRate: 4.0,
		dataYear: 2023,
		source: "world-bank",
	},
};

// `code` is intentionally `string`: callers pass unvalidated values (localStorage
// preferences, DB columns) and rely on the `undefined` return to detect misses —
// including valid ISO codes we simply have no PPP data for.
export function getCountry(code: string): Country | undefined {
	return COUNTRIES[code as SupportedCountryCode];
}

// Best-effort fallback for migrating old `currency`-only preferences. Picks the most
// common country for shared currencies (EUR -> DE).
export function countryForCurrency(currency: string): Country | undefined {
	const preferred: Record<string, SupportedCountryCode> = { EUR: "DE" };
	const code = preferred[currency];
	if (code) return COUNTRIES[code];
	return Object.values(COUNTRIES).find((c) => c.currency === currency);
}
