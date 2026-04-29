import { storage } from "wxt/utils/storage";

export interface ExtensionSettings {
	/** When false, do not annotate pages. Default true. */
	enabled: boolean;
}

/** Stored in chrome.storage.local. */
export const extensionSettings = storage.defineItem<ExtensionSettings>("local:wageslav3ExtensionSettings", {
	fallback: { enabled: true },
});
