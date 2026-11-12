/**
 * Helpers to bridge between a Date and the string form `<input type="datetime-local">` uses
 * (`YYYY-MM-DDTHH:MM` in the user's local timezone).
 */

function pad(value: number): string {
	return value.toString().padStart(2, "0");
}

export function dateToInputValue(d: Date): string {
	const year = d.getFullYear();
	const month = pad(d.getMonth() + 1);
	const day = pad(d.getDate());
	const hours = pad(d.getHours());
	const minutes = pad(d.getMinutes());

	return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function inputValueToDate(value: string): Date {
	// Browsers emit `YYYY-MM-DDTHH:MM` (sometimes with seconds). `new Date(...)`
	// interprets that as local time, which is what we want for shift entry.
	return new Date(value);
}
