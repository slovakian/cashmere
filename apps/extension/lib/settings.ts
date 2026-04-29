import { storage } from "wxt/utils/storage";

import { DEFAULT_CURRENCY_CODE, getCurrencyOption } from "./currencies";

export const DEFAULT_HOURLY_RATE = 20;

export interface ExtensionSettings {
	/** When false, do not annotate pages. Default true. */
	enabled: boolean;
	/** User's hourly wage in the selected currency. Default 20. */
	hourlyRate: number;
	/** ISO 4217 currency code used for wage and matching prices. Default USD. */
	currencyCode: string;
}

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
	enabled: true,
	hourlyRate: DEFAULT_HOURLY_RATE,
	currencyCode: DEFAULT_CURRENCY_CODE,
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

	return {
		enabled: settings.enabled ?? DEFAULT_EXTENSION_SETTINGS.enabled,
		hourlyRate,
		currencyCode,
	};
}
