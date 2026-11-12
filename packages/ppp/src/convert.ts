import type { ConversionResult, Country, FeelsLikeResult } from "./types";

export function toIntlDollars(amountHome: number, home: Country): number {
	return amountHome / home.pppFactor;
}

export function fromIntlDollars(intlDollars: number, target: Country): number {
	return intlDollars * target.pppFactor;
}

export function convertPpp(
	amountHome: number,
	home: Country,
	target: Country
): ConversionResult {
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

// priceLevel = how cheap a country actually is, relative to its market FX.
//   priceLevel(C) = pppFactor(C) / marketFxRate(C)
// US ≈ 1.0; Thailand ≈ 13.5/36 ≈ 0.375 (cheaper).
// multiplier = priceLevel(home) / priceLevel(target)
//   = how much further the same nominal home money goes in the target.
export function convertFeelsLike(
	amountHome: number,
	home: Country,
	target: Country
): FeelsLikeResult {
	const homePriceLevel = home.pppFactor / home.marketFxRate;
	const targetPriceLevel = target.pppFactor / target.marketFxRate;
	const multiplier = homePriceLevel / targetPriceLevel;

	return {
		fromCountry: home,
		toCountry: target,
		fromAmount: amountHome,
		equivalentInHomeCurrency: amountHome * multiplier,
		multiplier,
		dataYearMin: Math.min(home.dataYear, target.dataYear),
	};
}
