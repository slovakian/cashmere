import { countryCodeEnum } from "@wageslav3/schemas";
import { z } from "zod";

export type { CountryCode } from "@wageslav3/schemas";

export const countrySchema = z.object({
	code: countryCodeEnum,
	name: z.string().min(1),
	currency: z.string().length(3),
	locale: z.string().min(2),
	pppFactor: z.number().positive(),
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
