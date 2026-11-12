/** Badge display formats, surfaced as a user setting (§7). */
export type DisplayFormat = "hoursMinutes" | "workDays";

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_WORKDAY = 8 * 60;

/**
 * Visible badge text inserted after a price, with a leading space, e.g. " (34h 15m)"
 * or " (4.2 work days)". Pure. The minutes input comes from `minutesToAfford`.
 */
export function formatBadge(
	minutes: number,
	format: DisplayFormat = "hoursMinutes"
): string {
	if (format === "workDays") {
		const days = minutes / MINUTES_PER_WORKDAY;

		return ` (${days.toFixed(1)} work days)`;
	}

	const total = Math.floor(minutes);

	if (total <= 0) {
		return " (<1m)";
	}

	if (total < MINUTES_PER_HOUR) {
		return ` (${total}m)`;
	}

	const hours = Math.floor(total / MINUTES_PER_HOUR);
	const mins = total % MINUTES_PER_HOUR;

	return ` (${hours}h ${mins}m)`;
}

function pluralise(value: number, unit: string): string {
	return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

/** Spelled-out accessible label for the badge (§6.17), e.g. "Life cost: 5 hours 0 minutes". */
export function formatBadgeAria(minutes: number): string {
	const total = Math.max(0, Math.floor(minutes));
	const hours = Math.floor(total / MINUTES_PER_HOUR);
	const mins = total % MINUTES_PER_HOUR;

	const parts =
		hours > 0
			? [pluralise(hours, "hour"), pluralise(mins, "minute")]
			: [pluralise(mins, "minute")];

	return `Life cost: ${parts.join(" ")}`;
}
