import { z } from "zod";

import { wageTypeEnum } from "./enums";

export const workSessionSchema = z.object({
	id: z.string(),
	userId: z.string(),
	jobId: z.string(),
	startedAt: z.date(),
	endedAt: z.date().nullable(),
	note: z.string().nullable(),
	wageTypeSnapshot: wageTypeEnum,
	hourlyRateMinorSnapshot: z.number().int(),
	currencySnapshot: z.string(),
	homeCountrySnapshot: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const workSessionInputSchema = workSessionSchema.pick({
	userId: true,
	jobId: true,
	startedAt: true,
	endedAt: true,
	note: true,
	wageTypeSnapshot: true,
	hourlyRateMinorSnapshot: true,
	currencySnapshot: true,
	homeCountrySnapshot: true,
});

export const workSessionResultSchema = workSessionSchema.pick({
	id: true,
	userId: true,
	jobId: true,
	startedAt: true,
	endedAt: true,
	note: true,
	wageTypeSnapshot: true,
	hourlyRateMinorSnapshot: true,
	currencySnapshot: true,
	homeCountrySnapshot: true,
	createdAt: true,
	updatedAt: true,
});
