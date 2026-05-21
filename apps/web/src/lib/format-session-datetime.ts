const dateFormatter = new Intl.DateTimeFormat(undefined, {
	month: "short",
	day: "numeric",
	year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
	hour: "numeric",
	minute: "2-digit",
});

export function formatSessionDate(d: Date): string {
	return dateFormatter.format(d);
}

export function formatSessionTime(d: Date): string {
	return timeFormatter.format(d);
}

export function formatSessionDateTime(d: Date): string {
	return `${formatSessionDate(d)}, ${formatSessionTime(d)}`;
}
