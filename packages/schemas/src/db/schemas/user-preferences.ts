import { z } from "zod";

// `comparisonCountryCodes` remains on the Prisma model as a legacy JSON TEXT
// column (cleared to `[]` on write). Full/input/result schemas still mirror the
// column for row-shaped validation; the app-level value schema omits it.
export const userPreferencesSchema = z.object({
	id: z.string(),
	userId: z.string(),
	hourlyWage: z.string(),
	homeCountryCode: z.string(),
	comparisonCountryCodes: z.string(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const userPreferencesInputSchema = userPreferencesSchema.pick({
	userId: true,
	hourlyWage: true,
	homeCountryCode: true,
	comparisonCountryCodes: true,
});

export const userPreferencesResultSchema = userPreferencesSchema.pick({
	id: true,
	userId: true,
	hourlyWage: true,
	homeCountryCode: true,
	comparisonCountryCodes: true,
	createdAt: true,
	updatedAt: true,
});

/**
 * App-level preferences written by the timer / preferences API.
 * Country codes are plain strings (ISO alpha-2) for home currency selection.
 */
export const userPreferencesValueSchema = z.object({
	hourlyWage: z.string(),
	homeCountryCode: z.string(),
});

export type UserPreferencesValue = z.infer<typeof userPreferencesValueSchema>;
