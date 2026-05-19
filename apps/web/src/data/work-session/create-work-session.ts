import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wageslav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";
import type { TimerSnapshotSession } from "~/data/timer/get-timer-snapshot";

/**
 * Effective hourly rate (minor units of the job's currency), frozen onto the
 * session at creation. SALARY jobs derive it from annual salary / annual hours.
 * See `packages/db/AGENTS.md`.
 */
function effectiveHourlyMinor(job: {
	wageType: "HOURLY" | "SALARY";
	hourlyRateMinor: number | null;
	annualSalaryMinor: number | null;
	annualHours: number | null;
}): number {
	if (job.wageType === "HOURLY") {
		if (job.hourlyRateMinor == null) {
			throw new Error("HOURLY job is missing hourlyRateMinor");
		}
		return job.hourlyRateMinor;
	}

	if (job.annualSalaryMinor == null || !job.annualHours) {
		throw new Error("SALARY job is missing annualSalaryMinor or annualHours");
	}
	return Math.round(job.annualSalaryMinor / job.annualHours);
}

export const createWorkSession = createServerFn({ method: "POST" })
	.inputValidator(z.object({ jobId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<TimerSnapshotSession> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const job = await prisma.job.findFirst({
			where: { id: data.jobId, userId },
		});
		if (!job) {
			throw new Error("Job not found");
		}

		const existingLive = await prisma.workSession.findFirst({
			where: { userId, endedAt: null },
		});
		if (existingLive) {
			throw new Error("A live work session already exists");
		}

		const session = await prisma.workSession.create({
			data: {
				userId,
				jobId: job.id,
				startedAt: new Date(),
				wageTypeSnapshot: job.wageType,
				hourlyRateMinorSnapshot: effectiveHourlyMinor(job),
				currencySnapshot: job.currency,
			},
		});

		return {
			id: session.id,
			jobId: session.jobId,
			startedAt: session.startedAt.getTime(),
			wageTypeSnapshot: session.wageTypeSnapshot,
			hourlyRateMinorSnapshot: session.hourlyRateMinorSnapshot,
			currencySnapshot: session.currencySnapshot,
			homeCountrySnapshot: session.homeCountrySnapshot,
			breaks: [],
		};
	});
