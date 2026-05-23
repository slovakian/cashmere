import { describe, expect, it } from "vitest";

import { effectiveHourlyRate } from "./effective-rate";

describe("effectiveHourlyRate", () => {
	it("returns rate + currency for an HOURLY job with hourlyRateMinor", () => {
		expect(
			effectiveHourlyRate({
				id: "j1",
				name: "Barista",
				wageType: "HOURLY",
				hourlyRateMinor: 1800,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "EUR",
				isActive: true,
			}),
		).toEqual({ hourlyRate: 18, currency: "EUR" });
	});

	it("derives hourly from annualSalaryMinor / annualHours for SALARY jobs", () => {
		expect(
			effectiveHourlyRate({
				id: "j2",
				name: "Engineer",
				wageType: "SALARY",
				hourlyRateMinor: null,
				annualSalaryMinor: 10_400_000,
				annualHours: 2000,
				currency: "USD",
				isActive: false,
			}),
		).toEqual({ hourlyRate: 52, currency: "USD" });
	});

	it("returns null when SALARY is missing annualHours", () => {
		expect(
			effectiveHourlyRate({
				id: "j3",
				name: "Salary nojourns",
				wageType: "SALARY",
				hourlyRateMinor: null,
				annualSalaryMinor: 5_000_000,
				annualHours: null,
				currency: "USD",
				isActive: false,
			}),
		).toBeNull();
	});

	it("returns null when HOURLY is missing hourlyRateMinor", () => {
		expect(
			effectiveHourlyRate({
				id: "j4",
				name: "Broken",
				wageType: "HOURLY",
				hourlyRateMinor: null,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "USD",
				isActive: false,
			}),
		).toBeNull();
	});

	it("returns null for non-positive rates", () => {
		expect(
			effectiveHourlyRate({
				id: "j5",
				name: "Zero",
				wageType: "HOURLY",
				hourlyRateMinor: 0,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "USD",
				isActive: false,
			}),
		).toBeNull();
	});
});
