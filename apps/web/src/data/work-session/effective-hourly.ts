/**
 * Effective hourly rate (minor units of the job's currency), frozen onto the
 * session at creation. SALARY jobs derive it from annual salary / annual hours.
 * See `packages/db/AGENTS.md`.
 */
export function effectiveHourlyMinor(job: {
	wageType: "HOURLY" | "SALARY";
	hourlyRateMinor: number | null;
	annualSalaryMinor: number | null;
	annualHours: number | null;
}): number {
	if (job.wageType === "HOURLY") {
		if (job.hourlyRateMinor == null) {
			throw new Error("HOURLY job is missing hourlyRateMinor");
		}

		return job.hourlyRateMinor;
	}

	if (job.annualSalaryMinor == null || !job.annualHours) {
		throw new Error("SALARY job is missing annualSalaryMinor or annualHours");
	}

	return Math.round(job.annualSalaryMinor / job.annualHours);
}
