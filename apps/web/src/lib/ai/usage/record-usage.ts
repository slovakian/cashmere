import { createPrismaClient } from "@wagesav3/db";

import { weightFor } from "./model-pricing";
import { getUtcPeriodDate } from "./period";
import type { RecordAiUsageInput } from "./types";

export async function recordAiUsage(input: RecordAiUsageInput): Promise<void> {
	const { userId, requestId, model, finishReason, usage } = input;

	if (usage.totalTokens <= 0) {
		return;
	}

	const prisma = createPrismaClient();
	const periodDate = getUtcPeriodDate();
	const weight = weightFor(model);

	const weighted = {
		promptTokens: Math.round(usage.promptTokens * weight),
		completionTokens: Math.round(usage.completionTokens * weight),
		totalTokens: Math.round(usage.totalTokens * weight),
	};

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
				promptTokens: weighted.promptTokens,
				completionTokens: weighted.completionTokens,
				totalTokens: weighted.totalTokens,
			},
			update: {
				promptTokens: { increment: weighted.promptTokens },
				completionTokens: { increment: weighted.completionTokens },
				totalTokens: { increment: weighted.totalTokens },
			},
		}),
	]);
}
