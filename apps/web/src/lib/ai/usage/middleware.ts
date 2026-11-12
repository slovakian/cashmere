import type { ChatMiddleware, UsageInfo } from "@tanstack/ai";

import { recordAiUsage } from "./record-usage";
import type { TokenUsageTotals } from "./types";

function emptyUsage(): TokenUsageTotals {
	return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
}

function addUsage(acc: TokenUsageTotals, usage: UsageInfo): TokenUsageTotals {
	return {
		promptTokens: acc.promptTokens + usage.promptTokens,
		completionTokens: acc.completionTokens + usage.completionTokens,
		totalTokens: acc.totalTokens + usage.totalTokens,
	};
}

export function createAiUsageMiddleware(userId: string): ChatMiddleware {
	const accumulated = emptyUsage();
	let finishReason: string | null = null;
	let requestId: string | null = null;
	let model: string | null = null;

	const persist = async () => {
		if (!requestId || accumulated.totalTokens <= 0) {
			return;
		}

		await recordAiUsage({
			userId,
			requestId,
			model,
			finishReason,
			usage: accumulated,
		});
	};

	return {
		name: "wagesav3-ai-usage",
		onStart(ctx) {
			requestId = ctx.requestId;
			model = ctx.model;
		},
		onUsage(_ctx, usage) {
			Object.assign(accumulated, addUsage(accumulated, usage));
		},
		onFinish(ctx, info) {
			requestId ??= ctx.requestId;
			model ??= ctx.model;
			finishReason = info.finishReason;

			if (info.usage && accumulated.totalTokens === 0) {
				Object.assign(accumulated, {
					promptTokens: info.usage.promptTokens,
					completionTokens: info.usage.completionTokens,
					totalTokens: info.usage.totalTokens,
				});
			}

			ctx.defer(
				persist()?.catch((error) => {
					console.error("[ai-usage] failed to record usage", error);
				}) ?? Promise.resolve()
			);
		},
		onAbort(ctx, info) {
			requestId ??= ctx.requestId;
			model ??= ctx.model;
			finishReason = info.reason ?? "abort";
			ctx.defer(
				persist()?.catch((error) => {
					console.error("[ai-usage] failed to record usage on abort", error);
				}) ?? Promise.resolve()
			);
		},
	};
}
