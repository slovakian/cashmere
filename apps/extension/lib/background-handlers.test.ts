import { fakeBrowser } from "wxt/testing/fake-browser";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountSnapshot } from "@wageslav3/schemas";

import { accountSnapshot } from "./account";
import {
	DEFAULT_EXTENSION_SETTINGS,
	extensionSettings,
} from "./settings";
import { refreshAndSeed } from "./background-handlers";

const snap: AccountSnapshot = {
	user: { id: "u1", email: "x@y", name: "X", image: null },
	activeJobId: "j1",
	jobs: [
		{
			id: "j1",
			name: "Barista",
			wageType: "HOURLY",
			hourlyRateMinor: 1800,
			annualSalaryMinor: null,
			annualHours: null,
			currency: "EUR",
			isActive: true,
		},
	],
};

beforeEach(async () => {
	fakeBrowser.reset();
	vi.unstubAllGlobals();
	await extensionSettings.setValue(DEFAULT_EXTENSION_SETTINGS);
});

describe("refreshAndSeed", () => {
	it("seeds selectedJobId once on first successful sync", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify(snap), { status: 200 })),
		);
		await refreshAndSeed();
		const settings = await extensionSettings.getValue();
		expect(settings.selectedJobId).toBe("j1");
		expect(settings.firstSyncCompleted).toBe(true);
		expect(await accountSnapshot.getValue()).toEqual(snap);
	});

	it("does not re-seed on later syncs after user changes selection", async () => {
		await extensionSettings.setValue({
			...DEFAULT_EXTENSION_SETTINGS,
			selectedJobId: null,
			firstSyncCompleted: true,
		});
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify(snap), { status: 200 })),
		);
		await refreshAndSeed();
		const settings = await extensionSettings.getValue();
		expect(settings.selectedJobId).toBeNull();
		expect(settings.firstSyncCompleted).toBe(true);
	});
});
