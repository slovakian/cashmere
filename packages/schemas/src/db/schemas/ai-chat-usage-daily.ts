import { z } from "zod";

export const aiChatUsageDailySchema = z.object({
	id: z.string(),
	userId: z.string(),
	periodDate: z.string(),
	promptTokens: z.number().int(),
	completionTokens: z.number().int(),
	totalTokens: z.number().int(),
	updatedAt: z.date(),
});

export const aiChatUsageDailyInputSchema = aiChatUsageDailySchema.pick({
	userId: true,
	periodDate: true,
	promptTokens: true,
	completionTokens: true,
	totalTokens: true,
});

export const aiChatUsageDailyResultSchema = aiChatUsageDailySchema.pick({
	periodDate: true,
	promptTokens: true,
	completionTokens: true,
	totalTokens: true,
	updatedAt: true,
});
