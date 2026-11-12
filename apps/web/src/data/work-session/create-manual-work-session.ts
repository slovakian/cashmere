import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";
import { effectiveHourlyMinor } from "~/data/work-session/effective-hourly";

const breakInput = z.object({
	startedAt: z.coerce.date(),
	endedAt: z.coerce.date(),
});

const inputSchema = z
	.object({
		jobId: z.string().min(1),
		startedAt: z.coerce.date(),
		endedAt: z.coerce.date(),
		note: z.string().trim().max(2000).optional().nullable(),
		breaks: z.array(breakInput).default([]),
	})
	.superRefine((value, ctx) => {
		if (value.endedAt.getTime() <= value.startedAt.getTime()) {
			ctx.addIssue({
				code: "custom",
				message: "endedAt must be after startedAt",
				path: ["endedAt"],
			});

			return;
		}

		const sessionStart = value.startedAt.getTime();
		const sessionEnd = value.endedAt.getTime();

		const sorted = [...value.breaks]
			.map((b, i) => ({ ...b, originalIndex: i }))
			.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

		let prevEnd = -Infinity;

		for (const br of sorted) {
			const s = br.startedAt.getTime();
			const e = br.endedAt.getTime();

			if (e <= s) {
				ctx.addIssue({
					code: "custom",
					message: "break endedAt must be after startedAt",
					path: ["breaks", br.originalIndex, "endedAt"],
				});
			}

			if (s < sessionStart || e > sessionEnd) {
				ctx.addIssue({
					code: "custom",
					message: "break must lie within the session window",
					path: ["breaks", br.originalIndex],
				});
			}

			if (s < prevEnd) {
				ctx.addIssue({
					code: "custom",
					message: "breaks must not overlap",
					path: ["breaks", br.originalIndex],
				});
			}

			prevEnd = Math.max(prevEnd, e);
		}
	});

export const createManualWorkSession = createServerFn({ method: "POST" })
	.inputValidator(inputSchema)
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ id: string }> => {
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
			throw new Error(
				"Finish your live work session before adding a manual one"
			);
		}

		const session = await prisma.workSession.create({
			data: {
				userId,
				jobId: job.id,
				startedAt: data.startedAt,
				endedAt: data.endedAt,
				note: data.note ?? null,
				wageTypeSnapshot: job.wageType,
				hourlyRateMinorSnapshot: effectiveHourlyMinor(job),
				currencySnapshot: job.currency,
				breaks:
					data.breaks.length > 0
						? {
								create: data.breaks.map((b) => ({
									startedAt: b.startedAt,
									endedAt: b.endedAt,
								})),
							}
						: undefined,
			},
		});

		return { id: session.id };
	});
