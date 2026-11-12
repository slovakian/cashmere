import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wagesav3/db";
import type { CountryCode } from "@wagesav3/schemas";
import { protectedMiddleware } from "~/data/middleware/protected";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";

import { updateJobSchema } from "./update-job-schema";

export const updateJob = createServerFn({ method: "POST" })
	.inputValidator(updateJobSchema)
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<TimerSnapshotJob> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const existing = await prisma.job.findFirst({
			where: { id: data.jobId, userId },
		});

		if (!existing) {
			throw new Error("Job not found");
		}

		const updates: Record<string, unknown> = {};

		if (data.name !== undefined) {
			updates.name = data.name;
		}

		if (data.currency !== undefined) {
			updates.currency = data.currency;
		}

		if (data.countryCode !== undefined) {
			updates.countryCode = data.countryCode;
		}

		if (existing.wageType === "HOURLY") {
			if (data.hourlyRateMinor !== undefined) {
				updates.hourlyRateMinor = data.hourlyRateMinor;
			}
		} else {
			if (data.annualSalaryMinor !== undefined) {
				updates.annualSalaryMinor = data.annualSalaryMinor;
			}

			if (data.annualHours !== undefined) {
				updates.annualHours = data.annualHours;
			}
		}

		if (data.notes !== undefined) {
			updates.notes = data.notes.length > 0 ? data.notes : null;
		}

		const job = await prisma.job.update({
			where: { id: existing.id },
			data: updates,
		});

		return {
			id: job.id,
			name: job.name,
			wageType: job.wageType,
			hourlyRateMinor: job.hourlyRateMinor,
			annualSalaryMinor: job.annualSalaryMinor,
			annualHours: job.annualHours,
			currency: job.currency,
			// SAFETY: Input validator already enforced an ISO country code or null.
			countryCode: job.countryCode as CountryCode | null,
			isActive: job.isActive,
			notes: job.notes,
		};
	});
