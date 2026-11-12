import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import {
	countryForCurrency,
	createMoneyFormatter,
	HOME_COUNTRIES,
} from "~/lib/currency-meta";

import { minorToMajor } from "./money";

const FALLBACK_COUNTRY = HOME_COUNTRIES.US;

function formatAmount(amount: number, currencyCode: string): string {
	const country = countryForCurrency(currencyCode) ?? FALLBACK_COUNTRY;

	return createMoneyFormatter(country).format(amount);
}

/** Human-readable wage label for job lists and the timer dropdown. */
export function formatJobWage(job: TimerSnapshotJob): string {
	if (job.wageType === "HOURLY" && job.hourlyRateMinor != null) {
		return `${formatAmount(minorToMajor(job.hourlyRateMinor), job.currency)}/hr`;
	}

	if (
		job.wageType === "SALARY" &&
		job.annualSalaryMinor != null &&
		job.annualHours &&
		job.annualHours > 0
	) {
		const hourly = minorToMajor(
			Math.round(job.annualSalaryMinor / job.annualHours)
		);

		return `${formatAmount(hourly, job.currency)}/hr effective`;
	}

	return "—";
}

/** Stored annual salary for SALARY jobs; null when not applicable or missing. */
export function formatJobAnnualSalary(job: TimerSnapshotJob): string | null {
	if (job.wageType !== "SALARY" || job.annualSalaryMinor == null) {
		return null;
	}

	return `${formatAmount(minorToMajor(job.annualSalaryMinor), job.currency)}/yr`;
}
