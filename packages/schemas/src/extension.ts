import { z } from "zod";

import { wageTypeEnum } from "./db";

// Re-export with the name used in the extension bridge (wageTypeEnum is the canonical source)
export { wageTypeEnum as wageTypeSchema };

export const accountSnapshotJobSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	wageType: wageTypeEnum,
	hourlyRateMinor: z.number().int().nullable(),
	annualSalaryMinor: z.number().int().nullable(),
	annualHours: z.number().int().nullable(),
	currency: z.string().length(3),
	isActive: z.boolean(),
});

export type AccountSnapshotJob = z.infer<typeof accountSnapshotJobSchema>;

export const accountSnapshotUserSchema = z.object({
	id: z.string().min(1),
	email: z.string(),
	name: z.string().nullable(),
	image: z.string().nullable(),
});

export type AccountSnapshotUser = z.infer<typeof accountSnapshotUserSchema>;

export const accountSnapshotSchema = z.object({
	user: accountSnapshotUserSchema,
	activeJobId: z.string().nullable(),
	jobs: z.array(accountSnapshotJobSchema),
});

export type AccountSnapshot = z.infer<typeof accountSnapshotSchema>;
