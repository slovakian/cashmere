import type { JobRecord } from "~/data/job/types";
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

/** Human-readable wage label for job lists. */
export function formatJobWage(job: JobRecord): string {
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
export function formatJobAnnualSalary(job: JobRecord): string | null {
	if (job.wageType !== "SALARY" || job.annualSalaryMinor == null) {
		return null;
	}

	return `${formatAmount(minorToMajor(job.annualSalaryMinor), job.currency)}/yr`;
}

export interface ActiveWageCopy {
	/** e.g. "Your wage is set to $27 an hour." */
	hourlySentence: string;
	/** Salary-derived only: amount + period for bold rendering, e.g. "$56,000 a year". */
	salaryBasis: string | null;
}

/** Home copy for the user's active job wage. */
export function describeActiveWage(job: JobRecord): ActiveWageCopy | null {
	if (job.wageType === "HOURLY" && job.hourlyRateMinor != null) {
		const hourly = formatAmount(
			minorToMajor(job.hourlyRateMinor),
			job.currency
		);

		return {
			hourlySentence: `Your wage is set to ${hourly} an hour.`,
			salaryBasis: null,
		};
	}

	if (
		job.wageType === "SALARY" &&
		job.annualSalaryMinor != null &&
		job.annualHours &&
		job.annualHours > 0
	) {
		const hourly = formatAmount(
			minorToMajor(Math.round(job.annualSalaryMinor / job.annualHours)),
			job.currency
		);

		const salary = formatAmount(
			minorToMajor(job.annualSalaryMinor),
			job.currency
		);

		return {
			hourlySentence: `Your wage is set to ${hourly} an hour.`,
			salaryBasis: `${salary} a year`,
		};
	}

	return null;
}
