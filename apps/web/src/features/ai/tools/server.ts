import { createJob } from "~/data/job/create-job";
import { deleteJob } from "~/data/job/delete-job";
import { getJobs } from "~/data/job/get-jobs";
import { setActiveJob } from "~/data/job/set-active-job";
import { updateJob } from "~/data/job/update-job";

import {
	createJobDef,
	deleteJobDef,
	listJobsDef,
	setActiveJobDef,
	suggestChoicesDef,
	updateJobDef,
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

const suggestChoicesTool = suggestChoicesDef.server(async () => ({
	presented: true,
}));

export const serverTools = [
	listJobs,
	createJobTool,
	updateJobTool,
	deleteJobTool,
	setActiveJobTool,
	suggestChoicesTool,
];
