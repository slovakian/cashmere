import { describe, expect, it } from "vitest";

import { DEFAULT_WEIGHT, MODEL_WEIGHTS, weightFor } from "../model-pricing";

describe(weightFor, () => {
	it("returns the configured weight for a known model", () => {
		expect(weightFor("mistralai/mistral-nemo")).toBe(
			MODEL_WEIGHTS["mistralai/mistral-nemo"]
		);
		expect(weightFor("deepseek/deepseek-v4-flash")).toBe(
			MODEL_WEIGHTS["deepseek/deepseek-v4-flash"]
		);
	});

	it("falls back to DEFAULT_WEIGHT for unknown models", () => {
		expect(weightFor("some/new-model")).toBe(DEFAULT_WEIGHT);
	});

	it("falls back to DEFAULT_WEIGHT for null/undefined", () => {
		expect(weightFor(null)).toBe(DEFAULT_WEIGHT);
		expect(weightFor(undefined)).toBe(DEFAULT_WEIGHT);
	});

	it("baseline weight is 1.0 (sanity check for the calibration)", () => {
		expect(MODEL_WEIGHTS["mistralai/mistral-nemo"]).toBe(1);
	});

	it("DEFAULT_WEIGHT is conservative (>= 2)", () => {
		expect(DEFAULT_WEIGHT).toBeGreaterThanOrEqual(2);
	});
});
