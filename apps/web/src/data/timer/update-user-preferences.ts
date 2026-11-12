import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wagesav3/db";
import { userPreferencesValueSchema } from "@wagesav3/schemas";
import { protectedMiddleware } from "~/data/middleware/protected";

/**
 * Upserts the signed-in user's timer preferences (home country, manual wage).
 * The DB still has a legacy `comparisonCountryCodes` column; writes clear it
 * to `[]` so leftover PPP pins do not linger.
 */
export const updateUserPreferences = createServerFn({ method: "POST" })
	.inputValidator(userPreferencesValueSchema)
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<void> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const payload = {
			hourlyWage: data.hourlyWage,
			homeCountryCode: data.homeCountryCode,
			// Clear legacy PPP comparison pins on every write.
			comparisonCountryCodes: "[]",
		};

		await prisma.userPreferences.upsert({
			where: { userId },
			create: { userId, ...payload },
			update: payload,
		});
	});
