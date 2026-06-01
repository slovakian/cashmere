import { describe, expect, it } from "vite-plus/test";

import { parseAmount } from "./number-parser";

describe("parseAmount — both separators present (rightmost is decimal, §6.1 rule 1)", () => {
	it.each([
		["1,234.56", 1234.56],
		["1.234,56", 1234.56],
		["1,234,567.89", 1234567.89],
		["1.234.567,89", 1234567.89],
		["1,23,456.78", 123456.78], // Indian grouping + dot decimal
	])("parses %s as %d", (raw, expected) => {
		expect.hasAssertions();
		expect(parseAmount(raw, { decimals: 2 })).toBeCloseTo(expected, 5);
	});
});

describe("parseAmount — single separator, decimal vs grouping (§6.1 rules 2-4)", () => {
	it("treats a separator with exactly the currency decimal count as decimal", () => {
		expect.hasAssertions();
		expect(parseAmount("12,99", { decimals: 2 })).toBeCloseTo(12.99, 5);
		expect(parseAmount("12.99", { decimals: 2 })).toBeCloseTo(12.99, 5);
	});

	it("treats a single three-digit group as grouping for two-decimal currencies", () => {
		expect.hasAssertions();
		expect(parseAmount("1.234", { decimals: 2 })).toBe(1234);
		expect(parseAmount("1,234", { decimals: 2 })).toBe(1234);
	});

	it("treats repeated single-type separators as grouping", () => {
		expect.hasAssertions();
		expect(parseAmount("1.234.567", { decimals: 2 })).toBe(1234567);
		expect(parseAmount("1,23,456", { decimals: 2 })).toBe(123456); // Indian
	});

	it("treats a short non-grouping trailing run as a decimal", () => {
		expect.hasAssertions();
		expect(parseAmount("12,5", { decimals: 2 })).toBeCloseTo(12.5, 5);
	});
});

describe("parseAmount — decimal-count variation (§6.4)", () => {
	it("never treats a trailing group as cents for a zero-decimal currency", () => {
		expect.hasAssertions();
		expect(parseAmount("1.234", { decimals: 0 })).toBe(1234);
		expect(parseAmount("1200", { decimals: 0 })).toBe(1200);
	});

	it("treats three trailing digits as the fraction for a three-decimal currency", () => {
		expect.hasAssertions();
		expect(parseAmount("1.234", { decimals: 3 })).toBeCloseTo(1.234, 5);
		expect(parseAmount("1,234", { decimals: 3 })).toBeCloseTo(1.234, 5);
	});
});

describe("parseAmount — whitespace grouping (§6.1)", () => {
	it.each([
		["1 234,56", 1234.56], // regular space (fr)
		["1 234,56", 1234.56], // no-break space
		["1 234,56", 1234.56], // thin space
		["1 234,56", 1234.56], // narrow no-break space
		["1 234 567", 1234567],
	])("strips %s grouping spaces", (raw, expected) => {
		expect.hasAssertions();
		expect(parseAmount(raw, { decimals: 2 })).toBeCloseTo(expected, 5);
	});
});

describe("parseAmount — non-Latin digit normalisation (§6.1)", () => {
	it("normalises Arabic-Indic digits", () => {
		expect.hasAssertions();
		expect(parseAmount("١٢٣", { decimals: 2 })).toBe(123);
	});

	it("normalises Persian digits", () => {
		expect.hasAssertions();
		expect(parseAmount("۱۲۳", { decimals: 2 })).toBe(123);
	});

	it("normalises fullwidth digits", () => {
		expect.hasAssertions();
		expect(parseAmount("１２３４", { decimals: 2 })).toBe(1234);
	});
});

describe("parseAmount — plain numbers and rejects", () => {
	it("parses a bare integer", () => {
		expect.hasAssertions();
		expect(parseAmount("1200", { decimals: 2 })).toBe(1200);
	});

	it("returns null for empty or non-numeric tokens", () => {
		expect.hasAssertions();
		expect(parseAmount("", { decimals: 2 })).toBeNull();
		expect(parseAmount("abc", { decimals: 2 })).toBeNull();
		expect(parseAmount("--", { decimals: 2 })).toBeNull();
	});

	it("defaults to two decimals when no hint is given", () => {
		expect.hasAssertions();
		expect(parseAmount("12,99")).toBeCloseTo(12.99, 5);
		expect(parseAmount("1.234")).toBe(1234);
	});
});
