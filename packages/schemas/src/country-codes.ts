import { z } from "zod";

/**
 * Canonical set of country codes the app supports (ISO 3166-1 alpha-2).
 *
 * This is the single source of truth for "which countries exist" across the
 * codebase. `@wageslav3/ppp` imports this list to key its `COUNTRIES` data
 * record, so the supported set always tracks the countries we can actually
 * compute PPP for. To add a country: add its code here AND add its PPP data in
 * `@wageslav3/ppp`'s `data.ts` (TypeScript enforces the record stays complete).
 */
export const COUNTRY_CODES = [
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

export type CountryCode = (typeof COUNTRY_CODES)[number];

/** Zod enum mirroring {@link COUNTRY_CODES}; use at every validation boundary. */
export const countryCodeEnum = z.enum(COUNTRY_CODES);
