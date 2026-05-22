import { storage } from "wxt/utils/storage";

import { DEFAULT_CURRENCY_CODE, getCurrencyOption } from "./currencies";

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
}

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
	enabled: true,
	hourlyRate: DEFAULT_HOURLY_RATE,
	currencyCode: DEFAULT_CURRENCY_CODE,
	themeMode: "dark",
	selectedJobId: null,
	firstSyncCompleted: false,
};

/** Stored in chrome.storage.local. */
export const extensionSettings = storage.defineItem<ExtensionSettings>(
	"local:wageslav3ExtensionSettings",
	{
		fallback: DEFAULT_EXTENSION_SETTINGS,
	},
);

export function normalizeExtensionSettings(
	settings: Partial<ExtensionSettings>,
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
		themeModeRaw === "light" || themeModeRaw === "dark" || themeModeRaw === "system"
			? themeModeRaw
			: DEFAULT_EXTENSION_SETTINGS.themeMode;

	return {
		enabled: settings.enabled ?? DEFAULT_EXTENSION_SETTINGS.enabled,
		hourlyRate,
		currencyCode,
		themeMode,
		selectedJobId:
			typeof settings.selectedJobId === "string" && settings.selectedJobId.length > 0
				? settings.selectedJobId
				: null,
		firstSyncCompleted:
			typeof settings.firstSyncCompleted === "boolean" ? settings.firstSyncCompleted : false,
	};
}
