import { z } from "zod";

import { countryCodeEnum } from "@wageslav3/schemas";

export type { CountryCode } from "@wageslav3/schemas";

export const countrySchema = z.object({
	code: countryCodeEnum,
	name: z.string().min(1),
	currency: z.string().length(3),
	locale: z.string().min(2),
	pppFactor: z.number().positive(),
	// Local currency units per USD at market exchange rate (US = 1.0). The gap
	// between this and pppFactor is what powers the "feels-like" multiplier.
	marketFxRate: z.number().positive(),
	dataYear: z.number().int().min(1990).max(2100),
	source: z.enum(["world-bank", "oecd", "imf", "manual"]),
});

export type Country = z.infer<typeof countrySchema>;

export interface ConversionResult {
	fromCountry: Country;
	toCountry: Country;
	fromAmount: number;
	toAmount: number;
	intlDollars: number;
	dataYearMin: number;
}

export interface FeelsLikeResult {
	fromCountry: Country;
	toCountry: Country;
	fromAmount: number; // amount in home currency
	equivalentInHomeCurrency: number; // headline number, in HOME currency
	multiplier: number; // equivalentInHomeCurrency / fromAmount
	dataYearMin: number;
}
