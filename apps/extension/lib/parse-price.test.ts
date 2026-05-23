import { describe, expect, it } from "vite-plus/test";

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

	it("parses plain dollar amounts", () => {
		expect.hasAssertions();
		const hits = findPrices("Costs $12");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBe(12);
	});

	it("parses comma-separated dollars", () => {
		expect.hasAssertions();
		const hits = findPrices("Listed at $1,234.56");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBeCloseTo(EXPECTED_COMMA_AMOUNT);
	});

	it("allows space after dollar sign", () => {
		expect.hasAssertions();
		const hits = findPrices("Pay $ 5 only");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBe(5);
	});

	it("parses whitespace-separated price parts from fragmented DOM text", () => {
		expect.hasAssertions();
		const hits = findPrices("Pay $\n12\n.\n99 today");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBe(EXPECTED_CENTS_AMOUNT);
	});

	it("parses comma-separated dollars with whitespace around separators", () => {
		expect.hasAssertions();
		const hits = findPrices("Listed at $1 , 234 . 56");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBeCloseTo(EXPECTED_COMMA_AMOUNT);
	});

	it("does not extend match into trailing letters", () => {
		expect.hasAssertions();
		const hits = findPrices("Bad $12abc");
		expect(hits).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(hits[FIRST_HIT_INDEX]?.amount).toBe(12);
		const compact = findPrices("$12abc");
		expect(compact).toHaveLength(EXPECTED_SINGLE_HIT);
		expect(compact[FIRST_HIT_INDEX]?.end).toBe(3);
	});

	it("returns multiple matches in order", () => {
		expect.hasAssertions();
		const hits = findPrices("$1 and $2.50");
		expect(hits).toHaveLength(2);
		expect(hits[0]?.amount).toBe(1);
		expect(hits[1]?.amount).toBe(2.5);
	});

	it("parses selected currency symbols and codes", () => {
		expect.hasAssertions();

		expect(findPrices("Only €12.99 today", "EUR")[FIRST_HIT_INDEX]?.amount).toBe(
			EXPECTED_CENTS_AMOUNT,
		);
		expect(findPrices("Only EUR 12.99 today", "EUR")[FIRST_HIT_INDEX]?.amount).toBe(
			EXPECTED_CENTS_AMOUNT,
		);
		expect(findPrices("Only 12.99 € today", "EUR")[FIRST_HIT_INDEX]?.amount).toBe(
			EXPECTED_CENTS_AMOUNT,
		);
	});

	it("ignores other currency symbols", () => {
		expect.hasAssertions();

		expect(findPrices("Only €12.99 today", "USD")).toStrictEqual([]);
	});

	it("rejects zero and negative-looking matches", () => {
		expect.hasAssertions();
		expect(findPrices("$0")).toStrictEqual([]);
		expect(findPrices("$0.00")).toStrictEqual([]);
	});

	it("returns empty when no prices", () => {
		expect.hasAssertions();
		expect(findPrices("no dollars here")).toStrictEqual([]);
	});
});
