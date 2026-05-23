import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.fn<(calls: unknown) => Promise<unknown>>();
const eventCreate = vi.fn<(args: { data: Record<string, unknown> }) => Promise<unknown>>();
const dailyUpsert =
	vi.fn<
		(args: {
			where: unknown;
			create: Record<string, unknown>;
			update: Record<string, unknown>;
		}) => Promise<unknown>
	>();

vi.mock("@wageslav3/db", () => ({
	createPrismaClient: () => ({
		$transaction: tx,
		aiChatUsageEvent: { create: eventCreate },
		aiChatUsageDaily: { upsert: dailyUpsert },
	}),
}));

import { recordAiUsage } from "../record-usage";

beforeEach(() => {
	tx.mockReset();
	eventCreate.mockReset();
	dailyUpsert.mockReset();
	tx.mockImplementation(async (calls: unknown) => {
		// The real signature is $transaction(promises[]). The mocked methods above
		// return undefined when called — we just need to assert what arguments they
		// were invoked with by the time $transaction is called.
		return calls;
	});
});

describe("recordAiUsage", () => {
	it("stores RAW tokens on the event row", async () => {
		await recordAiUsage({
			userId: "u1",
			requestId: "r1",
			model: "qwen/qwen3-asr-flash-2026-02-10",
			finishReason: "stop",
			usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
		});

		expect(eventCreate).toHaveBeenCalledTimes(1);
		expect(eventCreate.mock.calls[0]![0].data).toMatchObject({
			model: "qwen/qwen3-asr-flash-2026-02-10",
			promptTokens: 100,
			completionTokens: 50,
			totalTokens: 150,
		});
	});

	it("stores WEIGHTED tokens on the daily upsert", async () => {
		// qwen ASR weight = 2.0
		await recordAiUsage({
			userId: "u1",
			requestId: "r1",
			model: "qwen/qwen3-asr-flash-2026-02-10",
			finishReason: "stop",
			usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
		});

		expect(dailyUpsert).toHaveBeenCalledTimes(1);
		const args = dailyUpsert.mock.calls[0]![0];
		expect(args.create).toMatchObject({
			promptTokens: 200,
			completionTokens: 100,
			totalTokens: 300,
		});
		expect(args.update).toMatchObject({
			promptTokens: { increment: 200 },
			completionTokens: { increment: 100 },
			totalTokens: { increment: 300 },
		});
	});

	it("uses weight 1.0 for the baseline chat model", async () => {
		await recordAiUsage({
			userId: "u1",
			requestId: "r1",
			model: "mistralai/mistral-nemo",
			finishReason: "stop",
			usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
		});

		const args = dailyUpsert.mock.calls[0]![0];
		expect(args.create.totalTokens).toBe(150);
	});

	it("applies DEFAULT_WEIGHT for unknown models", async () => {
		await recordAiUsage({
			userId: "u1",
			requestId: "r1",
			model: "anthropic/claude-future",
			finishReason: "stop",
			usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
		});

		const args = dailyUpsert.mock.calls[0]![0];
		// DEFAULT_WEIGHT is 2.0 — see model-pricing.ts
		expect(args.create.totalTokens).toBe(40);
	});

	it("skips when totalTokens is zero", async () => {
		await recordAiUsage({
			userId: "u1",
			requestId: "r1",
			model: "mistralai/mistral-nemo",
			finishReason: "stop",
			usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
		});
		expect(eventCreate).not.toHaveBeenCalled();
		expect(dailyUpsert).not.toHaveBeenCalled();
	});
});
