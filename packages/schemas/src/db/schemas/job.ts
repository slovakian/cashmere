import { z } from "zod";

import { wageTypeEnum } from "./enums";

export const jobSchema = z.object({
	id: z.string(),
	userId: z.string(),
	name: z.string(),
	wageType: wageTypeEnum,
	hourlyRateMinor: z.number().int().nullable(),
	annualSalaryMinor: z.number().int().nullable(),
	annualHours: z.number().int().nullable(),
	currency: z.string(),
	isActive: z.boolean(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const jobInputSchema = jobSchema.pick({
	userId: true,
	name: true,
	wageType: true,
	hourlyRateMinor: true,
	annualSalaryMinor: true,
	annualHours: true,
	currency: true,
	isActive: true,
});

export const jobResultSchema = jobSchema.pick({
	id: true,
	userId: true,
	name: true,
	wageType: true,
	hourlyRateMinor: true,
	annualSalaryMinor: true,
	annualHours: true,
	currency: true,
	isActive: true,
	createdAt: true,
	updatedAt: true,
});
