import { storage } from "wxt/utils/storage";

import { accountSnapshotSchema } from "@wagesav3/schemas";
import type { AccountSnapshot } from "@wagesav3/schemas";

import { effectiveHourlyRate } from "./effective-rate";
import { snapshotUrl } from "./extension-origin";
import type { ExtensionSettings } from "./settings";

export type { AccountSnapshot } from "@wagesav3/schemas";

export const accountSnapshot = storage.defineItem<AccountSnapshot | null>(
	"local:wagesav3AccountSnapshot",
	{ fallback: null }
);

export type WageSource = "manual" | "job" | "unavailable";

export interface ResolvedWage {
	hourlyRate: number;
	currency: string;
	source: WageSource;
}

export function resolveActiveWage(
	settings: Pick<
		ExtensionSettings,
		"selectedJobId" | "hourlyRate" | "currencyCode"
	>,
	snapshot: AccountSnapshot | null
): ResolvedWage {
	if (snapshot == null || settings.selectedJobId == null) {
		return {
			hourlyRate: settings.hourlyRate,
			currency: settings.currencyCode,
			source: "manual",
		};
	}

	const job = snapshot.jobs.find((j) => j.id === settings.selectedJobId);

	if (!job) {
		return {
			hourlyRate: 0,
			currency: settings.currencyCode,
			source: "unavailable",
		};
	}

	const rate = effectiveHourlyRate(job);

	if (!rate) {
		return { hourlyRate: 0, currency: job.currency, source: "unavailable" };
	}

	return { ...rate, source: "job" };
}

export function applyFirstSyncSeed(
	settings: ExtensionSettings,
	snapshot: AccountSnapshot | null
): ExtensionSettings {
	if (settings.firstSyncCompleted) {
		return settings;
	}

	if (snapshot == null) {
		return settings;
	}

	return {
		...settings,
		selectedJobId: snapshot.activeJobId ?? settings.selectedJobId,
		firstSyncCompleted: true,
	};
}

export async function refreshAccountSnapshot(): Promise<AccountSnapshot | null> {
	let response: Response;

	try {
		response = await fetch(snapshotUrl(), {
			method: "GET",
			credentials: "include",
			headers: { accept: "application/json" },
		});
	} catch {
		return await accountSnapshot.getValue();
	}

	if (response.status === 401) {
		await accountSnapshot.setValue(null);

		return null;
	}

	if (!response.ok) {
		return await accountSnapshot.getValue();
	}

	const json = await response.json().catch(() => null);
	const parsed = accountSnapshotSchema.safeParse(json);

	if (!parsed.success) {
		await accountSnapshot.setValue(null);

		return null;
	}

	await accountSnapshot.setValue(parsed.data);

	return parsed.data;
}
