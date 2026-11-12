import type { CountryCode } from "@wagesav3/schemas";

/** Job shape returned by job server functions (list / create / update). */
export interface JobRecord {
	id: string;
	name: string;
	wageType: "HOURLY" | "SALARY";
	hourlyRateMinor: number | null;
	annualSalaryMinor: number | null;
	annualHours: number | null;
	currency: string;
	countryCode: CountryCode | null;
	isActive: boolean;
	notes: string | null;
}
