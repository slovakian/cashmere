import { z } from "zod";

import { countryCodeEnum } from "../../country-codes";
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
	countryCode: countryCodeEnum.nullable(),
	isActive: z.boolean(),
	notes: z.string().nullable(),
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
	countryCode: true,
	isActive: true,
	notes: true,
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
	countryCode: true,
	isActive: true,
	notes: true,
	createdAt: true,
	updatedAt: true,
});
