import { describe, expect, it } from "vite-plus/test";

import { formatLifeCostAnnotation, formatWorkTime, formatWorkTimeInner } from "./format-time";

describe("formatWorkTimeInner", () => {
	it("shows sub-hour minutes", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(59.9)).toBe("59m");
	});

	it("shows 60m as 1h", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(60)).toBe("1h");
	});

	it("uses hours and minutes under one workday", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(61)).toBe("1h 1m");
		expect(formatWorkTimeInner(479)).toBe("7h 59m");
	});

	it("shows whole hours from 8h until multi-day threshold", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(480)).toBe("8h");
		expect(formatWorkTimeInner(4799)).toBe("79h");
	});

	it("shows days from 80h until work-year threshold", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(4800)).toBe("10d");
		expect(formatWorkTimeInner(124_999)).toBe("260d");
	});

	it("shows years at and beyond work-year threshold", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(125_000)).toBe("1y");
		expect(formatWorkTimeInner(124_800 * 3)).toBe("3y");
	});

	it("uses less than one minute for non-positive", () => {
		expect.hasAssertions();
		expect(formatWorkTimeInner(0)).toBe("<1m");
		expect(formatWorkTimeInner(-5)).toBe("<1m");
	});
});

describe("formatWorkTime", () => {
	it("wraps inner label in parentheses except for less than one minute", () => {
		expect.hasAssertions();
		expect(formatWorkTime(61)).toBe("(1h 1m)");
		expect(formatWorkTime(0)).toBe("(<1m)");
	});
});

describe("formatLifeCostAnnotation", () => {
	it("returns parenthesized work time with a leading space", () => {
		expect.hasAssertions();
		expect(formatLifeCostAnnotation(37.5)).toBe(" (37m)");
	});
});
