import { describe, expect, it, vi } from "vitest";

const envMock = vi.hoisted(() => ({ APP_STAGE: "jason" }));

vi.mock(import("@wagesav3/env/server"), () => ({
	env: envMock,
}));

import { isLocalAiDev, shouldEnforceAiUsageLimits } from "../is-local-dev";

describe(isLocalAiDev, () => {
	it("returns true for personal Alchemy dev stages", () => {
		envMock.APP_STAGE = "jason";
		expect(isLocalAiDev()).toBe(true);
		expect(shouldEnforceAiUsageLimits()).toBe(false);
	});

	it("returns false for prod", () => {
		envMock.APP_STAGE = "prod";
		expect(isLocalAiDev()).toBe(false);
		expect(shouldEnforceAiUsageLimits()).toBe(true);
	});

	it("returns false for PR preview stages", () => {
		envMock.APP_STAGE = "pr-42";
		expect(isLocalAiDev()).toBe(false);
		expect(shouldEnforceAiUsageLimits()).toBe(true);
	});
});
