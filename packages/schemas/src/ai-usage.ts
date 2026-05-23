import { z } from "zod";

export const aiUsageStatusSchema = z.enum(["ok", "warn", "exceeded"]);

export const aiUsageSummarySchema = z.object({
	used: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
	percent: z.number().min(0).max(1),
	periodKey: z.string(),
	resetsAt: z.string(),
	status: aiUsageStatusSchema,
});

export type AiUsageSummary = z.infer<typeof aiUsageSummarySchema>;
