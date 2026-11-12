import {
	COUNTRIES,
	convertFeelsLike,
	flagEmoji,
	getCountry,
} from "@wagesav3/ppp";
import type { Country, FeelsLikeResult } from "@wagesav3/ppp";

import { DEFAULT_HOME_COUNTRY } from "../store/slices/preferences-slice";

export interface Comparison {
	code: string;
	country: Country;
	flag: string;
	result: FeelsLikeResult;
}

/**
 * Pure "feels-like" rows for pinned comparison countries. Shared by the Zustand
 * selectors and the route loader (SSR uses earnings=0 so multipliers render
 * without depending on client clock state).
 */
export function computeComparisons(
	homeCountryCode: string,
	comparisonCountryCodes: string[],
	earnings: number
): Comparison[] {
	const home = getCountry(homeCountryCode) ?? COUNTRIES[DEFAULT_HOME_COUNTRY];

	return comparisonCountryCodes
		.map((code) => {
			const country = getCountry(code);

			if (!country) {
				return null;
			}

			return {
				code,
				country,
				flag: flagEmoji(code),
				result: convertFeelsLike(earnings, home, country),
			};
		})
		.filter((c): c is Comparison => c !== null);
}
