// WXT exposes import.meta.env.WXT_* values at build time.
// See https://wxt.dev/guide/essentials/config/environment-variables.html

const FALLBACK_ORIGIN = "http://localhost:3000";

// SAFETY: WXT defines `WXT_WAGESAV3_ORIGIN` in the extension build env when set.
export const WAGESAV3_ORIGIN: string =
	(import.meta.env.WXT_WAGESAV3_ORIGIN as string | undefined) ??
	FALLBACK_ORIGIN;

export function snapshotUrl(): string {
	return `${WAGESAV3_ORIGIN}/api/extension/snapshot`;
}

export function signInUrl(): string {
	return `${WAGESAV3_ORIGIN}/login?return=extension`;
}

export function manageJobsUrl(): string {
	return `${WAGESAV3_ORIGIN}/jobs`;
}

export function signOutUrl(): string {
	return `${WAGESAV3_ORIGIN}/`;
}
