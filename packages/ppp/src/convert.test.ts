import { describe, expect, it } from "vite-plus/test";

import { convertFeelsLike, convertPpp } from "./convert";
import { COUNTRIES } from "./data";
import { type Country, countrySchema } from "./types";

const US = COUNTRIES.US as Country;
const TH = COUNTRIES.TH as Country;
const DE = COUNTRIES.DE as Country;
const GB = COUNTRIES.GB as Country;
const JP = COUNTRIES.JP as Country;

describe("convertPpp", () => {
	it("converts USD earnings into Thai baht via the intl-$ pivot", () => {
		const result = convertPpp(40, US, TH);
		expect(result.intlDollars).toBeCloseTo(40, 5);
		expect(result.toAmount).toBeCloseTo(40 * TH.pppFactor, 5);
	});

	it("is identity when home and target are the same country", () => {
		const result = convertPpp(123.45, DE, DE);
		expect(result.toAmount).toBeCloseTo(123.45, 5);
	});

	it("round-trips within float epsilon", () => {
		const forward = convertPpp(57.5, GB, JP);
		const back = convertPpp(forward.toAmount, JP, GB);
		expect(back.toAmount).toBeCloseTo(57.5, 5);
	});

	it("reports min data year across both endpoints", () => {
		const result = convertPpp(10, US, TH);
		expect(result.dataYearMin).toBe(Math.min(US.dataYear, TH.dataYear));
	});
});

describe("convertFeelsLike", () => {
	it("gives a multiplier > 1 for a cheaper target (US → Thailand)", () => {
		const result = convertFeelsLike(40, US, TH);
		expect(result.multiplier).toBeGreaterThan(1);
		// US priceLevel 1.0, TH priceLevel 11.5/34.8 ≈ 0.330 → ≈ 3.03×
		expect(result.multiplier).toBeCloseTo(3.03, 1);
		expect(result.equivalentInHomeCurrency).toBeCloseTo(40 * result.multiplier, 5);
	});

	it("gives a multiplier < 1 for a pricier target (Thailand → US)", () => {
		const result = convertFeelsLike(40, TH, US);
		expect(result.multiplier).toBeLessThan(1);
		expect(result.multiplier).toBeCloseTo(0.330, 2);
	});

	it("is multiplier 1 when home and target are the same country", () => {
		const result = convertFeelsLike(123.45, DE, DE);
		expect(result.multiplier).toBeCloseTo(1, 10);
		expect(result.equivalentInHomeCurrency).toBeCloseTo(123.45, 5);
	});

	it("keeps equivalentInHomeCurrency === amount * multiplier", () => {
		const result = convertFeelsLike(57.5, GB, JP);
		expect(result.equivalentInHomeCurrency).toBe(57.5 * result.multiplier);
	});

	it("reports min data year across both endpoints", () => {
		const result = convertFeelsLike(10, US, TH);
		expect(result.dataYearMin).toBe(Math.min(US.dataYear, TH.dataYear));
	});
});

describe("country dataset", () => {
	it("has every entry pass the zod schema", () => {
		for (const country of Object.values(COUNTRIES)) {
			expect(() => countrySchema.parse(country)).not.toThrow();
		}
	});

	it("rejects non-positive pppFactor", () => {
		expect(() => countrySchema.parse({ ...US, pppFactor: 0 })).toThrow(expect.any(Error));
		expect(() => countrySchema.parse({ ...US, pppFactor: -1 })).toThrow(expect.any(Error));
	});
});
