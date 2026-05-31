import { beforeEach, describe, expect, it, vi } from "vitest";

const { createJob, updateJob, getJobs } = vi.hoisted(() => ({
	createJob: vi.fn<() => Promise<unknown>>(),
	updateJob: vi.fn<() => Promise<unknown>>(),
	getJobs: vi.fn<() => Promise<unknown>>(),
}));

vi.mock("~/data/job/create-job", () => ({ createJob }));
vi.mock("~/data/job/update-job", () => ({ updateJob }));
vi.mock("~/data/job/delete-job", () => ({ deleteJob: vi.fn<() => Promise<unknown>>() }));
vi.mock("~/data/job/get-jobs", () => ({ getJobs }));
vi.mock("~/data/job/set-active-job", () => ({ setActiveJob: vi.fn<() => Promise<unknown>>() }));
vi.mock("~/data/work-session/create-manual-work-session", () => ({
	createManualWorkSession: vi.fn<() => Promise<unknown>>(),
}));
vi.mock("~/data/work-session/delete-work-session", () => ({
	deleteWorkSession: vi.fn<() => Promise<unknown>>(),
}));
vi.mock("~/data/work-session/get-work-sessions", () => ({
	getWorkSessions: vi.fn<() => Promise<unknown>>(),
}));
vi.mock("~/data/work-session/update-work-session", () => ({
	updateWorkSession: vi.fn<() => Promise<unknown>>(),
}));

import { serverTools } from "../server";

// Tool objects from def.server() have shape { name, execute, ... }
const byName = (name: string) => {
	const t = serverTools.find((tool) => tool.name === name);
	if (!t) throw new Error(`tool ${name} not found`);
	return t;
};

beforeEach(() => {
	createJob.mockReset();
	updateJob.mockReset();
	getJobs.mockReset();
});

describe("create_job server tool", () => {
	it("rejects HOURLY without hourlyRateMinor", async () => {
		await expect(
			byName("create_job").execute!({
				name: "X",
				wageType: "HOURLY",
				currency: "USD",
			} as never),
		).rejects.toThrow(/hourlyRateMinor is required/);
	});

	it("rejects HOURLY with notes (notes are SALARY-only)", async () => {
		await expect(
			byName("create_job").execute!({
				name: "X",
				wageType: "HOURLY",
				currency: "USD",
				hourlyRateMinor: 100,
				notes: "x",
			} as never),
		).rejects.toThrow(/notes is only valid on SALARY jobs/);
	});

	it("rejects SALARY without annualSalaryMinor or annualHours", async () => {
		await expect(
			byName("create_job").execute!({
				name: "X",
				wageType: "SALARY",
				currency: "USD",
			} as never),
		).rejects.toThrow(/annualSalaryMinor and annualHours are required/);
	});

	it("calls createJob for a valid SALARY payload", async () => {
		createJob.mockResolvedValueOnce({ id: "j1" });
		const result = await byName("create_job").execute!({
			name: "Google",
			wageType: "SALARY",
			currency: "USD",
			annualSalaryMinor: 25000000,
			annualHours: 1932,
			notes: "rationale",
		} as never);
		expect(createJob).toHaveBeenCalledTimes(1);
		expect(result).toEqual({ job: { id: "j1" } });
	});
});

describe("update_job server tool", () => {
	it("rejects notes without annualHours", async () => {
		await expect(
			byName("update_job").execute!({ jobId: "j1", notes: "x" } as never),
		).rejects.toThrow(/notes may only be written together with annualHours/);
	});
});
