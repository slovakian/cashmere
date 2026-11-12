import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn<() => Promise<{ totalTokens: number } | null>>();

vi.mock(import("@wagesav3/db"), () => ({
	createPrismaClient: () => ({
		aiChatUsageDaily: { findUnique },
	}),
}));

const envMock = vi.hoisted(() => ({ APP_STAGE: "jason" }));

vi.mock(import("@wagesav3/env/server"), () => ({
	env: envMock,
}));

import { assertAiUsageAllowed } from "../check-usage";

const exceededSummary = {
	used: 150_000,
	limit: 100_000,
	percent: 1,
	periodKey: "2026-05-24",
	resetsAt: "2026-05-25T00:00:00.000Z",
	status: "exceeded" as const,
};

beforeEach(() => {
	findUnique.mockReset();
	envMock.APP_STAGE = "jason";
	findUnique.mockResolvedValue({ totalTokens: exceededSummary.used });
});

describe(assertAiUsageAllowed, () => {
	it("throws when the daily limit is exceeded outside local dev", async () => {
		envMock.APP_STAGE = "prod";

		await expect(assertAiUsageAllowed("u1")).rejects.toMatchObject({
			code: "AI_USAGE_LIMIT",
			summary: expect.objectContaining({ status: "exceeded" }),
		});
	});

	it("allows usage when the daily limit is exceeded in a local dev stage", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

		const summary = await assertAiUsageAllowed("u1");

		expect(summary.status).toBe("exceeded");
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("[ai-usage] daily limit exceeded")
		);
		warn.mockRestore();
	});

	it("throws when the daily limit is exceeded on a PR preview stage", async () => {
		envMock.APP_STAGE = "pr-42";

		await expect(assertAiUsageAllowed("u1")).rejects.toMatchObject({
			code: "AI_USAGE_LIMIT",
		});
	});

	it("allows usage when under the daily limit", async () => {
		envMock.APP_STAGE = "prod";
		findUnique.mockResolvedValue({ totalTokens: 1000 });

		const summary = await assertAiUsageAllowed("u1");

		expect(summary.status).toBe("ok");
	});
});
