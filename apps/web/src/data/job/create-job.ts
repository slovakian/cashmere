import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { countryCodeEnum } from "@wagesav3/schemas";
import type { CountryCode } from "@wagesav3/schemas";
import { protectedMiddleware } from "~/data/middleware/protected";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";

const createJobSchema = z.discriminatedUnion("wageType", [
	z.object({
		name: z.string().trim().min(1).max(100),
		wageType: z.literal("HOURLY"),
		hourlyRateMinor: z.number().int().positive(),
		currency: z.string().length(3),
		countryCode: countryCodeEnum.optional(),
		setActive: z.boolean().optional(),
		notes: z.string().trim().max(2000).optional(),
	}),
	z.object({
		name: z.string().trim().min(1).max(100),
		wageType: z.literal("SALARY"),
		annualSalaryMinor: z.number().int().positive(),
		annualHours: z.number().int().positive(),
		currency: z.string().length(3),
		countryCode: countryCodeEnum.optional(),
		setActive: z.boolean().optional(),
		notes: z.string().trim().max(2000).optional(),
	}),
]);

export type CreateJobInput = z.infer<typeof createJobSchema>;

export const createJob = createServerFn({ method: "POST" })
	.inputValidator(createJobSchema)
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<TimerSnapshotJob> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const existingCount = await prisma.job.count({ where: { userId } });
		const shouldActivate = data.setActive ?? existingCount === 0;

		const createPayload = {
			userId,
			name: data.name,
			wageType: data.wageType,
			currency: data.currency,
			countryCode: data.countryCode ?? null,
			isActive: shouldActivate,
			notes: data.notes && data.notes.length > 0 ? data.notes : null,
			...(data.wageType === "HOURLY"
				? {
						hourlyRateMinor: data.hourlyRateMinor,
						annualSalaryMinor: null,
						annualHours: null,
					}
				: {
						hourlyRateMinor: null,
						annualSalaryMinor: data.annualSalaryMinor,
						annualHours: data.annualHours,
					}),
		} as const;

		// D1: interactive `$transaction(fn)` is unsupported — use batch form only.
		let job;

		if (shouldActivate) {
			const txResults = await prisma.$transaction([
				prisma.job.updateMany({
					where: { userId, isActive: true },
					data: { isActive: false },
				}),
				prisma.job.create({ data: createPayload }),
			]);

			job = txResults[1];
		} else {
			job = await prisma.job.create({ data: createPayload });
		}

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
