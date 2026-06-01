import { describe, expect, it } from "vite-plus/test";

import { BUNDLED_FX, convert, mergeFxOverrides } from "./fx-table";

const rates = {
	asOf: "2026-01-01",
	base: "USD",
	rates: { USD: 1, EUR: 0.5, GBP: 0.25 },
} as const;

describe("convert — pivot through USD (§6.13)", () => {
	it("returns the amount unchanged for the same currency", () => {
		expect.hasAssertions();
		expect(convert(10, "USD", "USD", rates)).toBe(10);
		expect(convert(10, "EUR", "EUR", rates)).toBe(10);
	});

	it("converts a foreign price into the wage currency", () => {
		expect.hasAssertions();
		expect(convert(10, "EUR", "USD", rates)).toBeCloseTo(20, 5);
		expect(convert(10, "USD", "EUR", rates)).toBeCloseTo(5, 5);
	});

	it("pivots between two non-USD currencies", () => {
		expect.hasAssertions();
		expect(convert(10, "EUR", "GBP", rates)).toBeCloseTo(5, 5);
	});

	it("returns null when a rate is missing", () => {
		expect.hasAssertions();
		expect(convert(10, "JPY", "USD", rates)).toBeNull();
	});
});

describe("convert — convert-foreign-off behaviour (§6.13)", () => {
	it("returns null for a foreign price when conversion is disabled", () => {
		expect.hasAssertions();
		expect(
			convert(10, "EUR", "USD", rates, { convertForeign: false }),
		).toBeNull();
	});

	it("still passes through a same-currency price when conversion is disabled", () => {
		expect.hasAssertions();
		expect(convert(10, "USD", "USD", rates, { convertForeign: false })).toBe(
			10,
		);
	});
});

describe("mergeFxOverrides", () => {
	it("layers user overrides over the bundled defaults", () => {
		expect.hasAssertions();
		const merged = mergeFxOverrides(rates, { EUR: 0.8 });
		expect(merged.rates.EUR).toBe(0.8);
		expect(merged.rates.GBP).toBe(0.25);
		expect(convert(10, "EUR", "USD", merged)).toBeCloseTo(12.5, 5);
	});

	it("does not mutate the base table", () => {
		expect.hasAssertions();
		mergeFxOverrides(rates, { EUR: 0.8 });
		expect(rates.rates.EUR).toBe(0.5);
	});
});

describe("BUNDLED_FX", () => {
	it("carries an asOf date stamp and a USD pivot of 1", () => {
		expect.hasAssertions();
		expect(BUNDLED_FX.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(BUNDLED_FX.rates.USD).toBe(1);
	});

	it("includes the common wage currencies", () => {
		expect.hasAssertions();
		for (const code of ["EUR", "GBP", "JPY", "CAD", "AUD", "INR"]) {
			expect(BUNDLED_FX.rates[code]).toBeGreaterThan(0);
		}
	});
});
