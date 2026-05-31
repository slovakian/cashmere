import { describe, expect, it } from "vite-plus/test";

import { flagEmoji } from "./flag";

describe("flagEmoji", () => {
	it("maps a two-letter code to regional-indicator emoji", () => {
		expect(flagEmoji("TH")).toBe("🇹🇭");
		expect(flagEmoji("US")).toBe("🇺🇸");
	});

	it("is case-insensitive", () => {
		expect(flagEmoji("th")).toBe("🇹🇭");
	});

	it("returns empty string for malformed input", () => {
		expect(flagEmoji("")).toBe("");
		expect(flagEmoji("U")).toBe("");
		expect(flagEmoji("USA")).toBe("");
		expect(flagEmoji("U1")).toBe("");
	});
});
