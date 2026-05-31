import { z } from "zod";

// `comparisonCountryCodes` is stored as a JSON-encoded string[] (SQLite/D1 has no
// array type). The full schema mirrors the Prisma column (a string); callers that
// want the decoded array use `userPreferencesValueSchema` below.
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
 * The app-level (decoded) shape, used at the API boundary where
 * `comparisonCountryCodes` is a real array rather than a JSON string. Country
 * codes are validated as plain strings (not the PPP-supported subset) so a code
 * that later loses PPP data still round-trips — display filtering handles it.
 */
export const userPreferencesValueSchema = z.object({
	hourlyWage: z.string(),
	homeCountryCode: z.string(),
	comparisonCountryCodes: z.array(z.string()),
});

export type UserPreferencesValue = z.infer<typeof userPreferencesValueSchema>;
