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

		await extensionSettings.setValue({
			enabled: false,
			hourlyRate: 35,
			currencyCode: "EUR",
			themeMode: "dark",
		});

		await expect(extensionSettings.getValue()).resolves.toEqual({
			enabled: false,
			hourlyRate: 35,
			currencyCode: "EUR",
			themeMode: "dark",
		});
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
});
