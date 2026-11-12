import { storage } from "wxt/utils/storage";

import { DEFAULT_CURRENCY_CODE, getCurrencyOption } from "./currencies";
import type { DisplayFormat } from "./engine/time-format";

export const DEFAULT_HOURLY_RATE = 20;

/** Popup UI theme. `system` follows the OS/browser light/dark preference. */
export type ThemeMode = "light" | "dark" | "system";

export interface ExtensionSettings {
	/** When false, do not annotate pages. Default true. */
	enabled: boolean;
	/** User's hourly wage in the selected currency. Default 20. */
	hourlyRate: number;
	/** ISO 4217 currency code used for wage and matching prices. Default USD. */
	currencyCode: string;
	/** Popup appearance. Default dark. */
	themeMode: ThemeMode;
	/** When non-null and signed in, annotate using the named job's wage instead of `hourlyRate`. */
	selectedJobId: string | null;
	/** True once we've seeded `selectedJobId` from the account's active job on a fresh sign-in. */
	firstSyncCompleted: boolean;
	/** Badge display format (§7). Default "hoursMinutes". */
	displayFormat: DisplayFormat;
	/** Skip prices below this amount, in the wage currency, to reduce clutter (§7). Default 0. */
	minThreshold: number;
	/** Convert foreign currencies via the bundled FX table (§6.13). Default true. */
	convertForeign: boolean;
	/** Per-symbol currency overrides, e.g. `{ "$": "CAD" }` (§6.2). */
	symbolDefaults: Record<string, string>;
	/** User FX rate overrides merged over the bundled table (§6.13). */
	fxOverrides: Record<string, number>;
	/** Hostnames the engine must never run on, e.g. banking sites (§7). */
	blockedDomains: string[];
}

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
	enabled: true,
	hourlyRate: DEFAULT_HOURLY_RATE,
	currencyCode: DEFAULT_CURRENCY_CODE,
	themeMode: "dark",
	selectedJobId: null,
	firstSyncCompleted: false,
	displayFormat: "hoursMinutes",
	minThreshold: 0,
	convertForeign: true,
	symbolDefaults: {},
	fxOverrides: {},
	blockedDomains: [],
};

/** Stored in chrome.storage.local. */
export const extensionSettings = storage.defineItem<ExtensionSettings>(
	"local:wagesav3ExtensionSettings",
	{
		fallback: DEFAULT_EXTENSION_SETTINGS,
	}
);

export function normalizeExtensionSettings(
	settings: Partial<ExtensionSettings>
): ExtensionSettings {
	const hourlyRate =
		typeof settings.hourlyRate === "number" &&
		Number.isFinite(settings.hourlyRate) &&
		settings.hourlyRate > 0
			? settings.hourlyRate
			: DEFAULT_HOURLY_RATE;

	const currencyCode =
		typeof settings.currencyCode === "string"
			? getCurrencyOption(settings.currencyCode).code
			: DEFAULT_CURRENCY_CODE;

	const themeModeRaw = settings.themeMode;

	const themeMode: ThemeMode =
		themeModeRaw === "light" ||
		themeModeRaw === "dark" ||
		themeModeRaw === "system"
			? themeModeRaw
			: DEFAULT_EXTENSION_SETTINGS.themeMode;

	const displayFormat: DisplayFormat =
		settings.displayFormat === "workDays" ||
		settings.displayFormat === "hoursMinutes"
			? settings.displayFormat
			: DEFAULT_EXTENSION_SETTINGS.displayFormat;

	const minThreshold =
		typeof settings.minThreshold === "number" &&
		Number.isFinite(settings.minThreshold) &&
		settings.minThreshold > 0
			? settings.minThreshold
			: 0;

	const symbolDefaults = sanitiseRecord(
		settings.symbolDefaults,
		(v): v is string => typeof v === "string"
	);

	const fxOverrides = sanitiseRecord(
		settings.fxOverrides,
		(v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0
	);

	const blockedDomains = Array.isArray(settings.blockedDomains)
		? settings.blockedDomains.filter(
				(d): d is string => typeof d === "string" && d.length > 0
			)
		: [];

	return {
		enabled: settings.enabled ?? DEFAULT_EXTENSION_SETTINGS.enabled,
		hourlyRate,
		currencyCode,
		themeMode,
		selectedJobId:
			typeof settings.selectedJobId === "string" &&
			settings.selectedJobId.length > 0
				? settings.selectedJobId
				: null,
		firstSyncCompleted:
			typeof settings.firstSyncCompleted === "boolean"
				? settings.firstSyncCompleted
				: false,
		displayFormat,
		minThreshold,
		convertForeign:
			typeof settings.convertForeign === "boolean"
				? settings.convertForeign
				: true,
		symbolDefaults,
		fxOverrides,
		blockedDomains,
	};
}

/** Keep only the entries of a record whose values pass `valid`. */
function sanitiseRecord<T>(
	source: unknown,
	valid: (value: unknown) => value is T
): Record<string, T> {
	if (source == null || typeof source !== "object") {
		return {};
	}

	const out: Record<string, T> = {};

	for (const [key, value] of Object.entries(source)) {
		if (valid(value)) {
			out[key] = value;
		}
	}

	return out;
}
