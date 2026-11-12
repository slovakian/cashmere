import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wagesav3/db";
import type { CountryCode } from "@wagesav3/schemas";
import { optionalAuthMiddleware } from "~/data/middleware/optional";

import type { JobRecord } from "./types";

/** Active job for the signed-in user, or null when anonymous / none set. */
export const getActiveJob = createServerFn({ method: "GET" })
	.middleware([optionalAuthMiddleware])
	.handler(async ({ context }): Promise<JobRecord | null> => {
		if (!context.session) {
			return null;
		}

		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const job = await prisma.job.findFirst({
			where: { userId, isActive: true },
			orderBy: { name: "asc" },
		});

		if (!job) {
			return null;
		}

		return {
			id: job.id,
			name: job.name,
			wageType: job.wageType,
			hourlyRateMinor: job.hourlyRateMinor,
			annualSalaryMinor: job.annualSalaryMinor,
			annualHours: job.annualHours,
			currency: job.currency,
			// SAFETY: Column stores codes validated at write time.
			countryCode: job.countryCode as CountryCode | null,
			isActive: job.isActive,
			notes: job.notes,
		};
	});
