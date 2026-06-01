import { describe, expect, it } from "vite-plus/test";

import { formatBadge, formatBadgeAria } from "./time-format";

describe("formatBadge — hoursMinutes (default, §5/§7)", () => {
	it("shows hours and minutes with a leading space", () => {
		expect.hasAssertions();
		expect(formatBadge(34 * 60 + 15)).toBe(" (34h 15m)");
	});

	it("keeps a zero-minute remainder so the unit is explicit", () => {
		expect.hasAssertions();
		expect(formatBadge(5 * 60)).toBe(" (5h 0m)");
	});

	it("shows bare minutes under an hour", () => {
		expect.hasAssertions();
		expect(formatBadge(37)).toBe(" (37m)");
	});

	it("floors fractional minutes", () => {
		expect.hasAssertions();
		expect(formatBadge(37.9)).toBe(" (37m)");
	});

	it("shows less than a minute for tiny or non-positive amounts", () => {
		expect.hasAssertions();
		expect(formatBadge(0.4)).toBe(" (<1m)");
		expect(formatBadge(0)).toBe(" (<1m)");
		expect(formatBadge(-5)).toBe(" (<1m)");
	});
});

describe("formatBadge — workDays (§7)", () => {
	it("renders work days to one decimal at 8h per day", () => {
		expect.hasAssertions();
		expect(formatBadge(4.2 * 480, "workDays")).toBe(" (4.2 work days)");
	});

	it("renders a single full day", () => {
		expect.hasAssertions();
		expect(formatBadge(480, "workDays")).toBe(" (1.0 work days)");
	});
});

describe("formatBadgeAria — spelled-out label (§6.17)", () => {
	it("spells out hours and minutes", () => {
		expect.hasAssertions();
		expect(formatBadgeAria(5 * 60)).toBe("Life cost: 5 hours 0 minutes");
	});

	it("uses singular units where appropriate", () => {
		expect.hasAssertions();
		expect(formatBadgeAria(61)).toBe("Life cost: 1 hour 1 minute");
	});

	it("omits the hour clause under an hour", () => {
		expect.hasAssertions();
		expect(formatBadgeAria(37)).toBe("Life cost: 37 minutes");
	});
});
