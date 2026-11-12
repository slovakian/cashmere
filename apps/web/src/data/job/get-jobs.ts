import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wagesav3/db";
import type { CountryCode } from "@wagesav3/schemas";
import { protectedMiddleware } from "~/data/middleware/protected";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";

export const getJobs = createServerFn({ method: "GET" })
	.middleware([protectedMiddleware])
	.handler(async ({ context }): Promise<TimerSnapshotJob[]> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const jobs = await prisma.job.findMany({
			where: { userId },
			orderBy: [{ isActive: "desc" }, { name: "asc" }],
		});

		return jobs.map((job) => ({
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
		}));
	});
