import { fakeBrowser } from "wxt/testing/fake-browser";
import { describe, expect, it, beforeEach } from "vitest";

import { extensionSettings } from "./settings";

describe("extensionSettings", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("defaults to enabled when storage is empty", async () => {
		expect.hasAssertions();
		await expect(extensionSettings.getValue()).resolves.toEqual({
			enabled: true,
		});
	});

	it("persists updates", async () => {
		expect.hasAssertions();

		await extensionSettings.setValue({ enabled: false });

		await expect(extensionSettings.getValue()).resolves.toEqual({
			enabled: false,
		});
	});
});
