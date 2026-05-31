import { describe, expect, it } from "vitest";

import { buildSsrComparisons } from "./build-ssr-comparisons";

describe("buildSsrComparisons", () => {
	it("returns rows for pinned countries at zero earnings", () => {
		const rows = buildSsrComparisons({
			hourlyWage: "25",
			homeCountryCode: "US",
			comparisonCountryCodes: ["TH"],
		});
		expect(rows).toHaveLength(1);
		expect(rows[0]!.code).toBe("TH");
		expect(rows[0]!.result.multiplier).toBeGreaterThan(1);
		expect(rows[0]!.result.equivalentInHomeCurrency).toBe(0);
	});

	it("returns empty when preferences are missing or have no pins", () => {
		expect(buildSsrComparisons(null)).toEqual([]);
		expect(
			buildSsrComparisons({
				hourlyWage: "25",
				homeCountryCode: "US",
				comparisonCountryCodes: [],
			}),
		).toEqual([]);
	});
});
