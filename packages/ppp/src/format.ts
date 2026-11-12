import type { Country } from "./types";

const ZERO_FRACTION_CURRENCIES = new Set([
	"JPY",
	"KRW",
	"VND",
	"CLP",
	"ISK",
	"HUF",
]);

export function createMoneyFormatter(country: Country): Intl.NumberFormat {
	return new Intl.NumberFormat(country.locale, {
		style: "currency",
		currency: country.currency,
		maximumFractionDigits: ZERO_FRACTION_CURRENCIES.has(country.currency)
			? 0
			: 2,
	});
}

export function formatAmount(amount: number, country: Country): string {
	return createMoneyFormatter(country).format(amount);
}
