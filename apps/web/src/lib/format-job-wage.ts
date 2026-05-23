import { COUNTRIES, countryForCurrency, createMoneyFormatter } from "@wageslav3/ppp";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";

import { minorToMajor } from "./money";

const FALLBACK_COUNTRY = COUNTRIES.US!;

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
		const hourly = minorToMajor(Math.round(job.annualSalaryMinor / job.annualHours));
		return `${formatAmount(hourly, job.currency)}/hr effective`;
	}

	return "—";
}
