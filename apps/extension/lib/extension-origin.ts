// apps/extension/lib/extension-origin.ts
// WXT exposes import.meta.env.WXT_* values at build time.
// See https://wxt.dev/guide/essentials/config/environment-variables.html

const FALLBACK_ORIGIN = "http://localhost:3000";

export const WAGESLAV_ORIGIN: string =
	(import.meta.env.WXT_WAGESLAV_ORIGIN as string | undefined) ?? FALLBACK_ORIGIN;

export function snapshotUrl(): string {
	return `${WAGESLAV_ORIGIN}/api/extension/snapshot`;
}

export function signInUrl(): string {
	return `${WAGESLAV_ORIGIN}/login?return=extension`;
}

export function manageJobsUrl(): string {
	return `${WAGESLAV_ORIGIN}/jobs`;
}

export function signOutUrl(): string {
	return `${WAGESLAV_ORIGIN}/`;
}
