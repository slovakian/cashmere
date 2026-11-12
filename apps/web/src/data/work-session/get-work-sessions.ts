import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export interface WorkSessionBreakRow {
	id: string;
	startedAt: number;
	endedAt: number;
}

export interface WorkSessionRow {
	id: string;
	jobId: string;
	jobName: string;
	startedAt: number;
	endedAt: number;
	note: string | null;
	wageTypeSnapshot: "HOURLY" | "SALARY";
	hourlyRateMinorSnapshot: number;
	currencySnapshot: string;
	breaks: WorkSessionBreakRow[];
}

export const getWorkSessions = createServerFn({ method: "GET" })
	.middleware([protectedMiddleware])
	.handler(async ({ context }): Promise<WorkSessionRow[]> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const sessions = await prisma.workSession.findMany({
			where: { userId, endedAt: { not: null } },
			orderBy: { startedAt: "desc" },
			include: {
				breaks: { orderBy: { startedAt: "asc" } },
				job: { select: { name: true } },
			},
		});

		return sessions.map((session) => ({
			id: session.id,
			jobId: session.jobId,
			jobName: session.job.name,
			startedAt: session.startedAt.getTime(),
			// SAFETY: Query filters `endedAt: { not: null }`; Prisma still types it nullable.
			endedAt: (session.endedAt as Date).getTime(),
			note: session.note,
			wageTypeSnapshot: session.wageTypeSnapshot,
			hourlyRateMinorSnapshot: session.hourlyRateMinorSnapshot,
			currencySnapshot: session.currencySnapshot,
			breaks: session.breaks
				.filter((b): b is typeof b & { endedAt: Date } => b.endedAt !== null)
				.map((b) => ({
					id: b.id,
					startedAt: b.startedAt.getTime(),
					endedAt: b.endedAt.getTime(),
				})),
		}));
	});
