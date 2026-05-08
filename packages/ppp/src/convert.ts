import type { ConversionResult, Country } from "./types";

export function toIntlDollars(amountHome: number, home: Country): number {
	return amountHome / home.pppFactor;
}

export function fromIntlDollars(intlDollars: number, target: Country): number {
	return intlDollars * target.pppFactor;
}

export function convertPpp(amountHome: number, home: Country, target: Country): ConversionResult {
	const intlDollars = toIntlDollars(amountHome, home);
	const toAmount = fromIntlDollars(intlDollars, target);
	return {
		fromCountry: home,
		toCountry: target,
		fromAmount: amountHome,
		toAmount,
		intlDollars,
		dataYearMin: Math.min(home.dataYear, target.dataYear),
	};
}
