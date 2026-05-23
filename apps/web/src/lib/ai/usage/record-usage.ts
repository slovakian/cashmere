import { createPrismaClient } from "@wageslav3/db";

import { getUtcPeriodDate } from "./period";
import type { RecordAiUsageInput } from "./types";

export async function recordAiUsage(input: RecordAiUsageInput): Promise<void> {
	const { userId, requestId, model, finishReason, usage } = input;
	if (usage.totalTokens <= 0) return;

	const prisma = createPrismaClient();
	const periodDate = getUtcPeriodDate();

	await prisma.$transaction([
		prisma.aiChatUsageEvent.create({
			data: {
				userId,
				requestId,
				model,
				promptTokens: usage.promptTokens,
				completionTokens: usage.completionTokens,
				totalTokens: usage.totalTokens,
				finishReason,
			},
		}),
		prisma.aiChatUsageDaily.upsert({
			where: {
				userId_periodDate: { userId, periodDate },
			},
			create: {
				userId,
				periodDate,
				promptTokens: usage.promptTokens,
				completionTokens: usage.completionTokens,
				totalTokens: usage.totalTokens,
			},
			update: {
				promptTokens: { increment: usage.promptTokens },
				completionTokens: { increment: usage.completionTokens },
				totalTokens: { increment: usage.totalTokens },
			},
		}),
	]);
}
