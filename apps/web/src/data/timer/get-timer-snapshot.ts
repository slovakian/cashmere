import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wageslav3/db";
import { optionalAuthMiddleware } from "~/data/middleware/optional";

export type TimerSnapshotJob = {
	id: string;
	name: string;
	wageType: "HOURLY" | "SALARY";
	hourlyRateMinor: number | null;
	annualSalaryMinor: number | null;
	annualHours: number | null;
	currency: string;
};

export type TimerSnapshotBreak = {
	id: string;
	startedAt: number;
	endedAt: number | null;
};

export type TimerSnapshotSession = {
	id: string;
	jobId: string;
	startedAt: number;
	wageTypeSnapshot: "HOURLY" | "SALARY";
	hourlyRateMinorSnapshot: number;
	currencySnapshot: string;
	homeCountrySnapshot: string | null;
	breaks: TimerSnapshotBreak[];
};

export type TimerSnapshot = {
	signedIn: boolean;
	activeJob: TimerSnapshotJob | null;
	liveSession: TimerSnapshotSession | null;
};

/**
 * Loader-callable read of everything the timer store needs to initialize:
 * the user's active Job and their currently-live WorkSession (with breaks).
 * Returns `signedIn: false` and nulls for anonymous visitors.
 */
export const getTimerSnapshot = createServerFn({ method: "GET" })
	.middleware([optionalAuthMiddleware])
	.handler(async ({ context }): Promise<TimerSnapshot> => {
		const userId = context.session?.user.id;

		if (!userId) {
			return { signedIn: false, activeJob: null, liveSession: null };
		}

		const prisma = createPrismaClient();

		const [job, session] = await Promise.all([
			prisma.job.findFirst({ where: { userId, isActive: true } }),
			prisma.workSession.findFirst({
				where: { userId, endedAt: null },
				orderBy: { startedAt: "desc" },
				include: { breaks: { orderBy: { startedAt: "asc" } } },
			}),
		]);

		return {
			signedIn: true,
			activeJob: job
				? {
						id: job.id,
						name: job.name,
						wageType: job.wageType,
						hourlyRateMinor: job.hourlyRateMinor,
						annualSalaryMinor: job.annualSalaryMinor,
						annualHours: job.annualHours,
						currency: job.currency,
					}
				: null,
			liveSession: session
				? {
						id: session.id,
						jobId: session.jobId,
						startedAt: session.startedAt.getTime(),
						wageTypeSnapshot: session.wageTypeSnapshot,
						hourlyRateMinorSnapshot: session.hourlyRateMinorSnapshot,
						currencySnapshot: session.currencySnapshot,
						homeCountrySnapshot: session.homeCountrySnapshot,
						breaks: session.breaks.map((b) => ({
							id: b.id,
							startedAt: b.startedAt.getTime(),
							endedAt: b.endedAt ? b.endedAt.getTime() : null,
						})),
					}
				: null,
		};
	});
