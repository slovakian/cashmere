import { createPrismaClient } from "@wagesav3/db";
import { env } from "@wagesav3/env/server";
import type { AiUsageSummary } from "@wagesav3/schemas";

import { AI_USAGE_LIMITS } from "./config";
import { shouldEnforceAiUsageLimits } from "./is-local-dev";
import { getUtcDailyResetAt, getUtcPeriodDate } from "./period";

function buildSummary(used: number): AiUsageSummary {
	const { dailyTokenLimit, warnAtPercent } = AI_USAGE_LIMITS;
	const percent = Math.min(used / dailyTokenLimit, 1);

	const status =
		used >= dailyTokenLimit
			? "exceeded"
			: percent >= warnAtPercent
				? "warn"
				: "ok";

	return {
		used,
		limit: dailyTokenLimit,
		percent,
		periodKey: getUtcPeriodDate(),
		resetsAt: getUtcDailyResetAt(),
		status,
	};
}

export async function getAiUsageSummaryForUser(
	userId: string
): Promise<AiUsageSummary> {
	const prisma = createPrismaClient();
	const periodDate = getUtcPeriodDate();

	const daily = await prisma.aiChatUsageDaily.findUnique({
		where: { userId_periodDate: { userId, periodDate } },
		select: { totalTokens: true },
	});

	return buildSummary(daily?.totalTokens ?? 0);
}

export class AiUsageLimitError extends Error {
	readonly code = "AI_USAGE_LIMIT" as const;
	readonly summary: AiUsageSummary;

	constructor(summary: AiUsageSummary) {
		super("Daily AI usage limit reached. Resets at midnight UTC.");
		this.name = "AiUsageLimitError";
		this.summary = summary;
	}
}

export async function assertAiUsageAllowed(
	userId: string
): Promise<AiUsageSummary> {
	const summary = await getAiUsageSummaryForUser(userId);

	if (summary.status !== "exceeded") {
		return summary;
	}

	if (!shouldEnforceAiUsageLimits()) {
		console.warn(
			`[ai-usage] daily limit exceeded (${summary.used}/${summary.limit} weighted tokens) but enforcement skipped (APP_STAGE=${env.APP_STAGE ?? "unknown"})`
		);

		return summary;
	}

	throw new AiUsageLimitError(summary);
}
