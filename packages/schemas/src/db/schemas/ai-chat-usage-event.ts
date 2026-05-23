import { z } from "zod";

export const aiChatUsageEventSchema = z.object({
	id: z.string(),
	userId: z.string(),
	requestId: z.string(),
	model: z.string().nullable(),
	promptTokens: z.number().int(),
	completionTokens: z.number().int(),
	totalTokens: z.number().int(),
	finishReason: z.string().nullable(),
	createdAt: z.date(),
});

export const aiChatUsageEventInputSchema = aiChatUsageEventSchema.pick({
	userId: true,
	requestId: true,
	model: true,
	promptTokens: true,
	completionTokens: true,
	totalTokens: true,
	finishReason: true,
});

export const aiChatUsageEventResultSchema = aiChatUsageEventSchema.pick({
	id: true,
	requestId: true,
	model: true,
	promptTokens: true,
	completionTokens: true,
	totalTokens: true,
	finishReason: true,
	createdAt: true,
});
