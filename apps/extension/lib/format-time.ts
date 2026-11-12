const MINS_PER_HOUR = 60;
const MINS_PER_WORKDAY = 60 * 8; // 480
const MINS_PER_MULTI_DAY = 60 * 80; // 4800 — 10 workdays; show hours above this

/** Above this threshold, show whole work-years (2080h each); below, show 8h workdays. */
const MINS_DAY_BUCKET_MAX_EXCLUSIVE = 125_000;
const MINS_PER_WORKYEAR = 60 * 2080; // 124800 — 260 workdays × 8h

/** Floored work-time label only (no parentheses), e.g. "1h 14m", "<1m". */
export function formatWorkTimeInner(totalMinutes: number): string {
	const m = Math.floor(totalMinutes);

	if (m <= 0) {
		return "<1m";
	}

	if (m < MINS_PER_HOUR) {
		return `${m}m`;
	}

	if (m < MINS_PER_WORKDAY) {
		const hours = Math.floor(m / MINS_PER_HOUR);
		const mins = m % MINS_PER_HOUR;

		return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
	}

	if (m < MINS_PER_MULTI_DAY) {
		const hours = Math.floor(m / MINS_PER_HOUR);

		return `${hours}h`;
	}

	if (m < MINS_DAY_BUCKET_MAX_EXCLUSIVE) {
		const days = Math.floor(m / MINS_PER_WORKDAY);

		return `${days}d`;
	}

	const years = Math.floor(m / MINS_PER_WORKYEAR);

	return `${years}y`;
}

/** Parenthesized work-time only, e.g. "(1h 14m)" — for tests / reuse. */
export function formatWorkTime(totalMinutes: number): string {
	const inner = formatWorkTimeInner(totalMinutes);

	return inner === "<1m" ? "(<1m)" : `(${inner})`;
}

/** Sibling text inserted after a USD price: " (1h 14m)". */
export function formatLifeCostAnnotation(totalMinutes: number): string {
	return ` (${formatWorkTimeInner(totalMinutes)})`;
}
