const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

export function formatDurationMs(ms: number): string {
	const safe = Math.max(0, Math.floor(ms));
	const hours = Math.floor(safe / MS_PER_HOUR);
	const minutes = Math.floor((safe % MS_PER_HOUR) / MS_PER_MINUTE);

	if (hours === 0 && minutes === 0) {
		return "0m";
	}

	if (hours === 0) {
		return `${minutes}m`;
	}

	if (minutes === 0) {
		return `${hours}h`;
	}

	return `${hours}h ${minutes}m`;
}
