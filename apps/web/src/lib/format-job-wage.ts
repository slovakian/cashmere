import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";

import { formatMajorAmount, minorToMajor } from "./money";

/** Human-readable wage label for job lists and the timer dropdown. */
export function formatJobWage(job: TimerSnapshotJob): string {
	if (job.wageType === "HOURLY" && job.hourlyRateMinor != null) {
		return `${formatMajorAmount(minorToMajor(job.hourlyRateMinor), job.currency)}/hr`;
	}

	if (
		job.wageType === "SALARY" &&
		job.annualSalaryMinor != null &&
		job.annualHours &&
		job.annualHours > 0
	) {
		const hourly = minorToMajor(Math.round(job.annualSalaryMinor / job.annualHours));
		return `${formatMajorAmount(hourly, job.currency)}/hr effective`;
	}

	return "—";
}
