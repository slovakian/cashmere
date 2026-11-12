import { createJob } from "~/data/job/create-job";
import { deleteJob } from "~/data/job/delete-job";
import { getJobs } from "~/data/job/get-jobs";
import { setActiveJob } from "~/data/job/set-active-job";
import { updateJob } from "~/data/job/update-job";
import { createManualWorkSession } from "~/data/work-session/create-manual-work-session";
import { deleteWorkSession } from "~/data/work-session/delete-work-session";
import { getWorkSessions } from "~/data/work-session/get-work-sessions";
import { updateWorkSession } from "~/data/work-session/update-work-session";

import {
	createJobDef,
	createSessionDef,
	deleteJobDef,
	deleteSessionDef,
	listJobsDef,
	listSessionsDef,
	setActiveJobDef,
	updateJobDef,
	updateSessionDef,
} from "./definitions";

// ---------- Jobs ----------

const listJobs = listJobsDef.server(async () => {
	const jobs = await getJobs();

	return { jobs };
});

const createJobTool = createJobDef.server(async (input) => {
	if (input.wageType === "HOURLY") {
		if (!input.hourlyRateMinor) {
			throw new Error("hourlyRateMinor is required for HOURLY jobs");
		}

		if (input.notes !== undefined) {
			throw new Error(
				"notes is only valid on SALARY jobs (it documents the annualHours rationale). Omit notes for HOURLY."
			);
		}

		const job = await createJob({
			data: {
				name: input.name,
				wageType: "HOURLY",
				currency: input.currency,
				countryCode: input.countryCode,
				hourlyRateMinor: input.hourlyRateMinor,
				setActive: input.setActive,
			},
		});

		return { job };
	}

	if (!input.annualSalaryMinor || !input.annualHours) {
		throw new Error(
			"annualSalaryMinor and annualHours are required for SALARY jobs"
		);
	}

	const job = await createJob({
		data: {
			name: input.name,
			wageType: "SALARY",
			currency: input.currency,
			countryCode: input.countryCode,
			annualSalaryMinor: input.annualSalaryMinor,
			annualHours: input.annualHours,
			setActive: input.setActive,
			notes: input.notes,
		},
	});

	return { job };
});

const updateJobTool = updateJobDef.server(async (input) => {
	if (input.notes !== undefined && input.annualHours === undefined) {
		throw new Error(
			"notes may only be written together with annualHours. Recompute annualHours and pass both fields, or omit notes."
		);
	}

	const job = await updateJob({ data: input });

	return { job };
});

const deleteJobTool = deleteJobDef.server(async ({ jobId }) => {
	const deleted = await deleteJob({ data: { jobId } });

	return { id: deleted.id };
});

const setActiveJobTool = setActiveJobDef.server(async ({ jobId }) => {
	await setActiveJob({ data: { jobId } });

	return { ok: true };
});

// ---------- Work sessions ----------

const listSessions = listSessionsDef.server(async ({ limit }) => {
	const rows = await getWorkSessions();
	const limited = rows.slice(0, limit ?? 20);

	return {
		sessions: limited.map((s) => ({
			id: s.id,
			jobId: s.jobId,
			jobName: s.jobName,
			startedAt: s.startedAt,
			endedAt: s.endedAt,
			note: s.note,
			currency: s.currencySnapshot,
			hourlyRateMinor: s.hourlyRateMinorSnapshot,
			totalBreakMs: s.breaks.reduce(
				(sum, b) => sum + (b.endedAt - b.startedAt),
				0
			),
		})),
	};
});

const createSession = createSessionDef.server(async (input) => {
	let { jobId } = input;

	if (!jobId) {
		const jobs = await getJobs();
		const active = jobs.find((j) => j.isActive) ?? jobs[0];

		if (!active) {
			throw new Error("No jobs found. Create a job first.");
		}

		jobId = active.id;
	}

	const created = await createManualWorkSession({
		data: {
			jobId,
			startedAt: new Date(input.startedAt),
			endedAt: new Date(input.endedAt),
			note: input.note ?? null,
			breaks:
				input.breaks?.map((b) => ({
					startedAt: new Date(b.startedAt),
					endedAt: new Date(b.endedAt),
				})) ?? [],
		},
	});

	return { id: created.id };
});

const updateSession = updateSessionDef.server(async (input) => {
	const updated = await updateWorkSession({
		data: {
			workSessionId: input.workSessionId,
			startedAt: new Date(input.startedAt),
			endedAt: new Date(input.endedAt),
			note: input.note ?? null,
		},
	});

	return { id: updated.id };
});

const deleteSession = deleteSessionDef.server(async ({ workSessionId }) => {
	const deleted = await deleteWorkSession({ data: { workSessionId } });

	return { id: deleted.id };
});

export const serverTools = [
	// Jobs
	listJobs,
	createJobTool,
	updateJobTool,
	deleteJobTool,
	setActiveJobTool,
	// Work sessions
	listSessions,
	createSession,
	updateSession,
	deleteSession,
];
