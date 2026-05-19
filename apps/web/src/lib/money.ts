/** Most currencies use 2 minor digits; good enough for a motivational tool. */
export const MINOR_PER_MAJOR = 100;

export function majorToMinor(major: number): number {
	return Math.round(major * MINOR_PER_MAJOR);
}

export function minorToMajor(minor: number): number {
	return minor / MINOR_PER_MAJOR;
}

export function formatMajorAmount(amount: number, currency: string): string {
	return new Intl.NumberFormat(undefined, {
		style: "currency",
		currency,
		maximumFractionDigits: 0,
	}).format(amount);
}
