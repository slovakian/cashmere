import { COUNTRY_CODES, type CountryCode } from "@wageslav3/schemas";

import type { Country } from "./types";

export { COUNTRY_CODES };

// pppFactor = local currency units per international dollar.
// Source: World Bank "PPP conversion factor, GDP (LCU per international $)" (PA.NUS.PPP),
// 2023 vintage where available, rounded. Values are intentionally approximate — the app
// is not a financial tool. To refresh, see https://data.worldbank.org/indicator/PA.NUS.PPP.
// Keyed by the canonical CountryCode union — TypeScript enforces that every
// supported country code has a corresponding PPP data row here.
export const COUNTRIES: Record<CountryCode, Country> = {
	US: {
		code: "US",
		name: "United States",
		currency: "USD",
		locale: "en-US",
		pppFactor: 1.0,
		dataYear: 2023,
		source: "world-bank",
	},
	CA: {
		code: "CA",
		name: "Canada",
		currency: "CAD",
		locale: "en-CA",
		pppFactor: 1.21,
		dataYear: 2023,
		source: "world-bank",
	},
	MX: {
		code: "MX",
		name: "Mexico",
		currency: "MXN",
		locale: "es-MX",
		pppFactor: 9.95,
		dataYear: 2023,
		source: "world-bank",
	},
	GB: {
		code: "GB",
		name: "United Kingdom",
		currency: "GBP",
		locale: "en-GB",
		pppFactor: 0.69,
		dataYear: 2023,
		source: "world-bank",
	},
	DE: {
		code: "DE",
		name: "Germany",
		currency: "EUR",
		locale: "de-DE",
		pppFactor: 0.74,
		dataYear: 2023,
		source: "world-bank",
	},
	FR: {
		code: "FR",
		name: "France",
		currency: "EUR",
		locale: "fr-FR",
		pppFactor: 0.74,
		dataYear: 2023,
		source: "world-bank",
	},
	IT: {
		code: "IT",
		name: "Italy",
		currency: "EUR",
		locale: "it-IT",
		pppFactor: 0.66,
		dataYear: 2023,
		source: "world-bank",
	},
	ES: {
		code: "ES",
		name: "Spain",
		currency: "EUR",
		locale: "es-ES",
		pppFactor: 0.62,
		dataYear: 2023,
		source: "world-bank",
	},
	JP: {
		code: "JP",
		name: "Japan",
		currency: "JPY",
		locale: "ja-JP",
		pppFactor: 102.0,
		dataYear: 2023,
		source: "world-bank",
	},
	KR: {
		code: "KR",
		name: "South Korea",
		currency: "KRW",
		locale: "ko-KR",
		pppFactor: 873.0,
		dataYear: 2023,
		source: "world-bank",
	},
	CN: {
		code: "CN",
		name: "China",
		currency: "CNY",
		locale: "zh-CN",
		pppFactor: 4.19,
		dataYear: 2023,
		source: "world-bank",
	},
	IN: {
		code: "IN",
		name: "India",
		currency: "INR",
		locale: "en-IN",
		pppFactor: 22.9,
		dataYear: 2023,
		source: "world-bank",
	},
	TH: {
		code: "TH",
		name: "Thailand",
		currency: "THB",
		locale: "th-TH",
		pppFactor: 13.5,
		dataYear: 2023,
		source: "world-bank",
	},
	VN: {
		code: "VN",
		name: "Vietnam",
		currency: "VND",
		locale: "vi-VN",
		pppFactor: 7900.0,
		dataYear: 2023,
		source: "world-bank",
	},
	BR: {
		code: "BR",
		name: "Brazil",
		currency: "BRL",
		locale: "pt-BR",
		pppFactor: 2.34,
		dataYear: 2023,
		source: "world-bank",
	},
	AU: {
		code: "AU",
		name: "Australia",
		currency: "AUD",
		locale: "en-AU",
		pppFactor: 1.45,
		dataYear: 2023,
		source: "world-bank",
	},
	ZA: {
		code: "ZA",
		name: "South Africa",
		currency: "ZAR",
		locale: "en-ZA",
		pppFactor: 7.4,
		dataYear: 2023,
		source: "world-bank",
	},
	AE: {
		code: "AE",
		name: "United Arab Emirates",
		currency: "AED",
		locale: "ar-AE",
		pppFactor: 2.0,
		dataYear: 2023,
		source: "world-bank",
	},
	TR: {
		code: "TR",
		name: "Turkey",
		currency: "TRY",
		locale: "tr-TR",
		pppFactor: 8.5,
		dataYear: 2023,
		source: "world-bank",
	},
	PL: {
		code: "PL",
		name: "Poland",
		currency: "PLN",
		locale: "pl-PL",
		pppFactor: 1.84,
		dataYear: 2023,
		source: "world-bank",
	},
};

// `code` is intentionally `string`: callers pass unvalidated values (localStorage
// preferences, DB columns) and rely on the `undefined` return to detect misses.
export function getCountry(code: string): Country | undefined {
	return COUNTRIES[code as CountryCode];
}

// Best-effort fallback for migrating old `currency`-only preferences. Picks the most
// common country for shared currencies (EUR -> DE).
export function countryForCurrency(currency: string): Country | undefined {
	const preferred: Record<string, CountryCode> = { EUR: "DE" };
	const code = preferred[currency];
	if (code) return COUNTRIES[code];
	return Object.values(COUNTRIES).find((c) => c.currency === currency);
}
