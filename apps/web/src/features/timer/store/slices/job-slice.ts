import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";

import type { JobSlice, TimerSliceCreator } from "../types";

/**
 * Signed-in users pick a Job (or "None" for manual wage). Anonymous users have
 * empty `jobs` and `selectedJobId` stays null — preferences supply the wage.
 */
export const createJobSlice: TimerSliceCreator<JobSlice> = (set) => ({
	jobs: [],
	selectedJobId: null,

	setSelectedJobId: (jobId) => {
		set({ selectedJobId: jobId });
	},

	syncJobsFromSnapshot: (jobs, selectedJobId) => {
		set({ jobs, selectedJobId });
	},
});

export function findSelectedJob(
	jobs: TimerSnapshotJob[],
	selectedJobId: string | null
): TimerSnapshotJob | null {
	if (!selectedJobId) {
		return null;
	}

	return jobs.find((job) => job.id === selectedJobId) ?? null;
}
