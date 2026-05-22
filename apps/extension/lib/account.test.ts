import { fakeBrowser } from "wxt/testing/fake-browser";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountSnapshot } from "@wageslav3/schemas";

import {
	accountSnapshot,
	applyFirstSyncSeed,
	refreshAccountSnapshot,
	resolveActiveWage,
} from "./account";
import { DEFAULT_EXTENSION_SETTINGS, type ExtensionSettings } from "./settings";

const sampleSnapshot: AccountSnapshot = {
	user: { id: "u1", email: "x@y.z", name: "X", image: null },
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
});

describe("refreshAccountSnapshot", () => {
	it("writes parsed snapshot to storage on 200", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify(sampleSnapshot), { status: 200 })),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toEqual(sampleSnapshot);
		expect(await accountSnapshot.getValue()).toEqual(sampleSnapshot);
	});

	it("clears snapshot and returns null on 401", async () => {
		await accountSnapshot.setValue(sampleSnapshot);
		vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 401 })));
		const result = await refreshAccountSnapshot();
		expect(result).toBeNull();
		expect(await accountSnapshot.getValue()).toBeNull();
	});

	it("keeps previous snapshot on network error", async () => {
		await accountSnapshot.setValue(sampleSnapshot);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new Error("network");
			}),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toEqual(sampleSnapshot);
		expect(await accountSnapshot.getValue()).toEqual(sampleSnapshot);
	});

	it("clears snapshot on schema validation failure", async () => {
		await accountSnapshot.setValue(sampleSnapshot);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify({ bogus: true }), { status: 200 })),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toBeNull();
	});
});

describe("resolveActiveWage", () => {
	const baseSettings: ExtensionSettings = {
		...DEFAULT_EXTENSION_SETTINGS,
		hourlyRate: 25,
		currencyCode: "USD",
		selectedJobId: null,
		firstSyncCompleted: false,
	};

	it("returns manual source when signed out", () => {
		expect(resolveActiveWage(baseSettings, null)).toEqual({
			hourlyRate: 25,
			currency: "USD",
			source: "manual",
		});
	});

	it("returns manual source when signed in but no job selected", () => {
		expect(resolveActiveWage(baseSettings, sampleSnapshot)).toEqual({
			hourlyRate: 25,
			currency: "USD",
			source: "manual",
		});
	});

	it("returns job source when signed in and job selected", () => {
		expect(
			resolveActiveWage({ ...baseSettings, selectedJobId: "j1" }, sampleSnapshot),
		).toEqual({ hourlyRate: 18, currency: "EUR", source: "job" });
	});

	it("returns unavailable when selected job is missing from snapshot", () => {
		expect(
			resolveActiveWage({ ...baseSettings, selectedJobId: "deleted" }, sampleSnapshot),
		).toEqual({ hourlyRate: 0, currency: "USD", source: "unavailable" });
	});

	it("returns unavailable for salary job missing annualHours", () => {
		const snap: AccountSnapshot = {
			...sampleSnapshot,
			jobs: [
				{
					id: "j1",
					name: "S",
					wageType: "SALARY",
					hourlyRateMinor: null,
					annualSalaryMinor: 5_000_000,
					annualHours: null,
					currency: "USD",
					isActive: true,
				},
			],
		};
		expect(resolveActiveWage({ ...baseSettings, selectedJobId: "j1" }, snap).source).toBe(
			"unavailable",
		);
	});
});

describe("applyFirstSyncSeed", () => {
	const settings = { ...DEFAULT_EXTENSION_SETTINGS, firstSyncCompleted: false };

	it("seeds selectedJobId from activeJobId on first sync", () => {
		const next = applyFirstSyncSeed(settings, sampleSnapshot);
		expect(next).toEqual({ ...settings, selectedJobId: "j1", firstSyncCompleted: true });
	});

	it("only marks firstSyncCompleted when no active job exists", () => {
		const snap = { ...sampleSnapshot, activeJobId: null };
		const next = applyFirstSyncSeed(settings, snap);
		expect(next).toEqual({ ...settings, selectedJobId: null, firstSyncCompleted: true });
	});

	it("returns the same object reference when already completed", () => {
		const done = { ...settings, firstSyncCompleted: true };
		expect(applyFirstSyncSeed(done, sampleSnapshot)).toBe(done);
	});

	it("returns the same object reference when signed out", () => {
		expect(applyFirstSyncSeed(settings, null)).toBe(settings);
	});
});
