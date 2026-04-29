import { storage } from "wxt/utils/storage";

/** How Life Cost appears next to a USD amount. */
export type AnnotationMode = "append" | "replace";

export interface ExtensionSettings {
	/** When false, do not annotate pages. Default true. */
	enabled: boolean;
	/** Append `$20 (1h)` vs replace `$20` with `$1h` (or bare `1h` if dollar prefix off). Default append. */
	mode: AnnotationMode;
	/** In replace mode: prefix work time with `$` (e.g. `$1h`). If false, show time only (`1h`). Default true. */
	replaceCurrencyPrefix: boolean;
}

/** Stored in chrome.storage.local. */
export const extensionSettings = storage.defineItem<ExtensionSettings>("local:wageslav3ExtensionSettings", {
	fallback: { enabled: true, mode: "append", replaceCurrencyPrefix: true },
});
