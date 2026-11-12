import { describe, expect, it } from "vitest";

import { createJobDef, createSessionDef, updateJobDef } from "../definitions";

describe("createJobDef.inputSchema", () => {
	it("accepts a HOURLY job with hourlyRateMinor and countryCode", () => {
		const parsed = createJobDef.inputSchema!.safeParse({
			name: "Home Depot",
			wageType: "HOURLY",
			currency: "USD",
			countryCode: "US",
			hourlyRateMinor: 1800,
		});

		expect(parsed.success).toBe(true);
	});

	it("accepts a SALARY job with annualSalaryMinor + annualHours + notes + countryCode", () => {
		const parsed = createJobDef.inputSchema!.safeParse({
			name: "Google",
			wageType: "SALARY",
			currency: "USD",
			countryCode: "US",
			annualSalaryMinor: 25_000_000,
			annualHours: 1932,
			notes:
				"45h/week × (52 − 4 weeks vacation) − ~12 holidays; lunch as job-time.",
		});

		expect(parsed.success).toBe(true);
	});

	it("rejects create_job without countryCode", () => {
		const parsed = createJobDef.inputSchema!.safeParse({
			name: "Home Depot",
			wageType: "HOURLY",
			currency: "USD",
			hourlyRateMinor: 1800,
		});

		expect(parsed.success).toBe(false);
	});

	it("rejects invalid countryCode values", () => {
		const parsed = createJobDef.inputSchema!.safeParse({
			name: "X",
			wageType: "HOURLY",
			currency: "USD",
			countryCode: "USA",
			hourlyRateMinor: 100,
		});

		expect(parsed.success).toBe(false);
	});

	it("rejects currency that is not 3 chars", () => {
		const parsed = createJobDef.inputSchema!.safeParse({
			name: "X",
			wageType: "HOURLY",
			currency: "US",
			countryCode: "US",
			hourlyRateMinor: 100,
		});

		expect(parsed.success).toBe(false);
	});

	it("rejects notes longer than 2000 chars", () => {
		const parsed = createJobDef.inputSchema!.safeParse({
			name: "X",
			wageType: "SALARY",
			currency: "USD",
			countryCode: "US",
			annualSalaryMinor: 100,
			annualHours: 1000,
			notes: "x".repeat(2001),
		});

		expect(parsed.success).toBe(false);
	});
});

describe("updateJobDef.inputSchema", () => {
	it("requires jobId", () => {
		const parsed = updateJobDef.inputSchema!.safeParse({ name: "X" });
		expect(parsed.success).toBe(false);
	});
});

describe("createSessionDef.inputSchema", () => {
	it("accepts ISO timestamps and optional breaks", () => {
		const parsed = createSessionDef.inputSchema!.safeParse({
			startedAt: "2026-05-20T08:00:00-07:00",
			endedAt: "2026-05-20T14:00:00-07:00",
			breaks: [
				{
					startedAt: "2026-05-20T11:00:00-07:00",
					endedAt: "2026-05-20T11:30:00-07:00",
				},
			],
		});

		expect(parsed.success).toBe(true);
	});
});
