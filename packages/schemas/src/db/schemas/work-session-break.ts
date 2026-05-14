import { z } from "zod";

export const workSessionBreakSchema = z.object({
	id: z.string(),
	workSessionId: z.string(),
	startedAt: z.date(),
	endedAt: z.date().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const workSessionBreakInputSchema = workSessionBreakSchema.pick({
	workSessionId: true,
	startedAt: true,
	endedAt: true,
});

export const workSessionBreakResultSchema = workSessionBreakSchema.pick({
	id: true,
	workSessionId: true,
	startedAt: true,
	endedAt: true,
	createdAt: true,
	updatedAt: true,
});
