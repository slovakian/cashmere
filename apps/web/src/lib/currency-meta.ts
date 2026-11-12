/**
 * Curated home-country / currency metadata for the timer and job wage UI.
 * Not purchasing-power data — just ISO codes, names, currencies, and locales
 * for formatting and the homepage country picker.
 */

export interface CurrencyCountry {
	code: string;
	name: string;
	currency: string;
	locale: string;
}

export const HOME_COUNTRY_CODES = [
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
] as const;

export type HomeCountryCode = (typeof HOME_COUNTRY_CODES)[number];

export const HOME_COUNTRIES: Record<HomeCountryCode, CurrencyCountry> = {
	US: {
		code: "US",
		name: "United States",
		currency: "USD",
		locale: "en-US",
	},
	CA: { code: "CA", name: "Canada", currency: "CAD", locale: "en-CA" },
	MX: { code: "MX", name: "Mexico", currency: "MXN", locale: "es-MX" },
	GB: {
		code: "GB",
		name: "United Kingdom",
		currency: "GBP",
		locale: "en-GB",
	},
	DE: { code: "DE", name: "Germany", currency: "EUR", locale: "de-DE" },
	FR: { code: "FR", name: "France", currency: "EUR", locale: "fr-FR" },
	IT: { code: "IT", name: "Italy", currency: "EUR", locale: "it-IT" },
	ES: { code: "ES", name: "Spain", currency: "EUR", locale: "es-ES" },
	JP: { code: "JP", name: "Japan", currency: "JPY", locale: "ja-JP" },
	KR: { code: "KR", name: "South Korea", currency: "KRW", locale: "ko-KR" },
	CN: { code: "CN", name: "China", currency: "CNY", locale: "zh-CN" },
	IN: { code: "IN", name: "India", currency: "INR", locale: "en-IN" },
	TH: { code: "TH", name: "Thailand", currency: "THB", locale: "th-TH" },
	VN: { code: "VN", name: "Vietnam", currency: "VND", locale: "vi-VN" },
	BR: { code: "BR", name: "Brazil", currency: "BRL", locale: "pt-BR" },
	AU: { code: "AU", name: "Australia", currency: "AUD", locale: "en-AU" },
	ZA: {
		code: "ZA",
		name: "South Africa",
		currency: "ZAR",
		locale: "en-ZA",
	},
	AE: {
		code: "AE",
		name: "United Arab Emirates",
		currency: "AED",
		locale: "ar-AE",
	},
	TR: { code: "TR", name: "Turkey", currency: "TRY", locale: "tr-TR" },
	PL: { code: "PL", name: "Poland", currency: "PLN", locale: "pl-PL" },
};

const ZERO_FRACTION_CURRENCIES = new Set([
	"JPY",
	"KRW",
	"VND",
	"CLP",
	"ISK",
	"HUF",
]);

/** Distinct ISO 4217 codes from the home-country list (sorted). */
export const SUPPORTED_CURRENCY_CODES = [
	...new Set(Object.values(HOME_COUNTRIES).map((c) => c.currency)),
].toSorted((a, b) => a.localeCompare(b));

export function isSupportedCurrency(code: string): boolean {
	return SUPPORTED_CURRENCY_CODES.includes(code);
}

export function getHomeCountry(code: string): CurrencyCountry | undefined {
	// SAFETY: Unknown codes miss the record; callers rely on `undefined`.
	return HOME_COUNTRIES[code as HomeCountryCode];
}

/** Best-effort currency → country (EUR → DE). */
export function countryForCurrency(
	currency: string
): CurrencyCountry | undefined {
	if (currency === "EUR") {
		return HOME_COUNTRIES.DE;
	}

	return Object.values(HOME_COUNTRIES).find((c) => c.currency === currency);
}

export function createMoneyFormatter(
	country: CurrencyCountry
): Intl.NumberFormat {
	return new Intl.NumberFormat(country.locale, {
		style: "currency",
		currency: country.currency,
		maximumFractionDigits: ZERO_FRACTION_CURRENCIES.has(country.currency)
			? 0
			: 2,
	});
}
