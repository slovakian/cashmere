import { fakeBrowser } from "wxt/testing/fake-browser";
import { describe, expect, it, beforeEach } from "vite-plus/test";

import {
	DEFAULT_EXTENSION_SETTINGS,
	extensionSettings,
	normalizeExtensionSettings,
} from "./settings";

describe("extensionSettings", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("defaults to enabled when storage is empty", async () => {
		expect.hasAssertions();
		await expect(extensionSettings.getValue()).resolves.toEqual(DEFAULT_EXTENSION_SETTINGS);
	});

	it("persists updates", async () => {
		expect.hasAssertions();

		const stored = {
			...DEFAULT_EXTENSION_SETTINGS,
			enabled: false,
			hourlyRate: 35,
			currencyCode: "EUR",
			themeMode: "dark" as const,
		};
		await extensionSettings.setValue(stored);

		await expect(extensionSettings.getValue()).resolves.toEqual(stored);
	});

	it("normalizes missing and invalid stored settings", () => {
		expect.hasAssertions();

		expect(normalizeExtensionSettings({ enabled: false })).toEqual({
			...DEFAULT_EXTENSION_SETTINGS,
			enabled: false,
		});
		expect(normalizeExtensionSettings({ hourlyRate: -1, currencyCode: "wat" })).toEqual(
			DEFAULT_EXTENSION_SETTINGS,
		);
		expect(normalizeExtensionSettings({ themeMode: "light" })).toEqual({
			...DEFAULT_EXTENSION_SETTINGS,
			themeMode: "light",
		});
		expect(normalizeExtensionSettings({ themeMode: "bogus" as never })).toEqual(
			DEFAULT_EXTENSION_SETTINGS,
		);
	});

	it("preserves selectedJobId and firstSyncCompleted", () => {
		const out = normalizeExtensionSettings({
			selectedJobId: "job_123",
			firstSyncCompleted: true,
		});
		expect(out.selectedJobId).toBe("job_123");
		expect(out.firstSyncCompleted).toBe(true);
	});

	it("defaults the new fields when absent", () => {
		const out = normalizeExtensionSettings({});
		expect(out.selectedJobId).toBeNull();
		expect(out.firstSyncCompleted).toBe(false);
	});

	it("treats empty selectedJobId as null", () => {
		expect(normalizeExtensionSettings({ selectedJobId: "" }).selectedJobId).toBeNull();
	});

	it("defaults the engine settings", () => {
		const out = normalizeExtensionSettings({});
		expect(out.displayFormat).toBe("hoursMinutes");
		expect(out.minThreshold).toBe(0);
		expect(out.convertForeign).toBe(true);
		expect(out.symbolDefaults).toEqual({});
		expect(out.fxOverrides).toEqual({});
		expect(out.blockedDomains).toEqual([]);
	});

	it("accepts a valid display format and rejects an invalid one", () => {
		expect(normalizeExtensionSettings({ displayFormat: "workDays" }).displayFormat).toBe(
			"workDays",
		);
		expect(normalizeExtensionSettings({ displayFormat: "bogus" as never }).displayFormat).toBe(
			"hoursMinutes",
		);
	});

	it("clamps a negative threshold to zero", () => {
		expect(normalizeExtensionSettings({ minThreshold: -10 }).minThreshold).toBe(0);
		expect(normalizeExtensionSettings({ minThreshold: 25 }).minThreshold).toBe(25);
	});

	it("keeps only valid symbol defaults and fx overrides", () => {
		const out = normalizeExtensionSettings({
			symbolDefaults: { $: "CAD", "€": 5 as never },
			fxOverrides: { EUR: 0.9, GBP: "x" as never, USD: -1 },
		});
		expect(out.symbolDefaults).toEqual({ $: "CAD" });
		expect(out.fxOverrides).toEqual({ EUR: 0.9 });
	});

	it("keeps only string entries in blockedDomains", () => {
		expect(
			normalizeExtensionSettings({ blockedDomains: ["bank.com", 5 as never, ""] }).blockedDomains,
		).toEqual(["bank.com"]);
	});
});
