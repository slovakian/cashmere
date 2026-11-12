import type { AccountSnapshotJob } from "@wagesav3/schemas";

export interface EffectiveRate {
	hourlyRate: number;
	currency: string;
}

const MINOR_UNITS_PER_MAJOR = 100;

export function effectiveHourlyRate(
	job: AccountSnapshotJob
): EffectiveRate | null {
	if (job.wageType === "HOURLY") {
		if (job.hourlyRateMinor == null || job.hourlyRateMinor <= 0) {
			return null;
		}

		return {
			hourlyRate: job.hourlyRateMinor / MINOR_UNITS_PER_MAJOR,
			currency: job.currency,
		};
	}

	if (
		job.annualSalaryMinor == null ||
		job.annualSalaryMinor <= 0 ||
		job.annualHours == null ||
		job.annualHours <= 0
	) {
		return null;
	}

	const hourlyMinor = job.annualSalaryMinor / job.annualHours;

	return {
		hourlyRate: hourlyMinor / MINOR_UNITS_PER_MAJOR,
		currency: job.currency,
	};
}
