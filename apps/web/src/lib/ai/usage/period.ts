/** UTC calendar day key for daily usage windows (`YYYY-MM-DD`). */
export function getUtcPeriodDate(date = new Date()): string {
	return date.toISOString().slice(0, 10);
}

/** ISO timestamp for the next UTC midnight (when the daily window resets). */
export function getUtcDailyResetAt(date = new Date()): string {
	const reset = new Date(date);
	reset.setUTCHours(24, 0, 0, 0);

	return reset.toISOString();
}
