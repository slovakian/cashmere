import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wageslav3/db";
import { userPreferencesValueSchema } from "@wageslav3/schemas";
import { protectedMiddleware } from "~/data/middleware/protected";

/**
 * Upserts the signed-in user's timer preferences (home country, pinned
 * comparison countries, manual wage). Country codes are validated as plain
 * strings rather than the PPP-supported subset, so a code that later loses PPP
 * data still persists — `getTimerSnapshot` + the selectors filter on read.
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
			// SQLite/D1 has no array type — persist as JSON text.
			comparisonCountryCodes: JSON.stringify(data.comparisonCountryCodes),
		};

		await prisma.userPreferences.upsert({
			where: { userId },
			create: { userId, ...payload },
			update: payload,
		});
	});
