import { fakeBrowser } from "wxt/testing/fake-browser";
import { describe, expect, it, beforeEach } from "vitest";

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

		await extensionSettings.setValue({ enabled: false, hourlyRate: 35, currencyCode: "EUR" });

		await expect(extensionSettings.getValue()).resolves.toEqual({
			enabled: false,
			hourlyRate: 35,
			currencyCode: "EUR",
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
	});
});
