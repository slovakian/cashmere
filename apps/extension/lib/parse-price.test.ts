import { describe, expect, it } from "vitest";
import { findPrices } from "./parse-price";

const EXPECTED_SINGLE_HIT = 1;
const FIRST_HIT_INDEX = 0;
const EXPECTED_CENTS_AMOUNT = 12.99;
const EXPECTED_COMMA_AMOUNT = 1234.56;

describe("findPrices", () => {
	it("parses dollar amounts with cents", () => {
		expect.hasAssertions();
		const hits = findPrices("Only $12.99 today");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBe(EXPECTED_CENTS_AMOUNT);
	});

	it("parses comma-separated dollars", () => {
		expect.hasAssertions();
		const hits = findPrices("Listed at $1,234.56");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBeCloseTo(EXPECTED_COMMA_AMOUNT);
	});

	it("returns empty when no prices", () => {
		expect.hasAssertions();
		expect(findPrices("no dollars here")).toStrictEqual([]);
	});
});
