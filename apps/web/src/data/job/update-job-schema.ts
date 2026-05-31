import { z } from "zod";

import { countryCodeEnum } from "@wageslav3/schemas";

export const updateJobSchema = z
	.object({
		jobId: z.string().min(1),
		name: z.string().trim().min(1).max(100).optional(),
		hourlyRateMinor: z.number().int().positive().optional(),
		annualSalaryMinor: z.number().int().positive().optional(),
		annualHours: z.number().int().positive().optional(),
		currency: z.string().length(3).optional(),
		countryCode: countryCodeEnum.optional(),
		notes: z.string().trim().max(2000).optional(),
	})
	.superRefine((value, ctx) => {
		// Coupling invariant: notes may only be written in the same call that writes annualHours.
		if (value.notes !== undefined && value.annualHours === undefined) {
			ctx.addIssue({
				code: "custom",
				path: ["notes"],
				message:
					"notes may only be written together with annualHours. Recompute annualHours and pass both fields, or omit notes.",
			});
		}
	});
