import { describe, expect, it } from "vitest";
import { findPrices } from "./parse-price";

describe("findPrices", () => {
	it("parses dollar amounts with cents", () => {
		const hits = findPrices("Only $12.99 today");
		expect(hits).toHaveLength(1);
		expect(hits[0]?.amount).toBe(12.99);
	});

	it("parses comma-separated dollars", () => {
		const hits = findPrices("Listed at $1,234.56");
		expect(hits).toHaveLength(1);
		expect(hits[0]?.amount).toBeCloseTo(1234.56);
	});

	it("returns empty when no prices", () => {
		expect(findPrices("no dollars here")).toEqual([]);
	});
});
