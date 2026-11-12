import { describe, expect, it } from "vitest";

import { updateJobSchema } from "./update-job-schema";

describe("updateJobSchema coupling invariant", () => {
	it("rejects notes without annualHours", () => {
		const result = updateJobSchema.safeParse({
			jobId: "job_1",
			notes: "user opted out",
		});

		expect(result.success).toBe(false);

		const issue = result.success
			? undefined
			: result.error.issues.find((i) => i.path.includes("notes"));

		expect(issue?.message).toMatch(/annualHours/);
	});

	it("accepts notes when annualHours is also passed", () => {
		const result = updateJobSchema.safeParse({
			jobId: "job_1",
			annualHours: 1960,
			notes:
				"40h/week × 50 weeks − 2 weeks vacation; user counts lunch as job-time. ≈ 1960h.",
		});

		expect(result.success).toBe(true);
	});

	it("accepts annualHours without notes", () => {
		const result = updateJobSchema.safeParse({
			jobId: "job_1",
			annualHours: 2080,
		});

		expect(result.success).toBe(true);
	});

	it("accepts unrelated updates that touch neither field", () => {
		const result = updateJobSchema.safeParse({
			jobId: "job_1",
			name: "Renamed",
		});

		expect(result.success).toBe(true);
	});
});
