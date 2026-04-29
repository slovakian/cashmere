import { annotatePage, cleanupLifeCostAnnotations } from "~/lib/annotate";
import { extensionSettings, normalizeExtensionSettings } from "~/lib/settings";

export default defineContentScript({
	matches: ["http://*/*", "https://*/*"],
	runAt: "document_idle",
	main(ctx) {
		const annotateIfEnabled = () => {
			if (document.body == null) {
				return;
			}

			void extensionSettings.getValue().then((storedSettings) => {
				const settings = normalizeExtensionSettings(storedSettings);
				if (!settings.enabled) {
					return;
				}

				annotatePage(document.body!, settings.hourlyRate, settings.currencyCode);
			});
		};

		const cleanupAndAnnotateFromSettings = () => {
			if (document.body == null) {
				return;
			}

			void extensionSettings.getValue().then((storedSettings) => {
				const settings = normalizeExtensionSettings(storedSettings);
				cleanupLifeCostAnnotations(document.body!);

				if (!settings.enabled) {
					return;
				}

				annotatePage(document.body!, settings.hourlyRate, settings.currencyCode);
			});
		};

		cleanupAndAnnotateFromSettings();

		ctx.addEventListener(window, "wxt:locationchange", () => {
			cleanupAndAnnotateFromSettings();
		});

		const observer = new MutationObserver(() => {
			annotateIfEnabled();
		});

		observer.observe(document.documentElement, {
			subtree: true,
			childList: true,
			characterData: true,
		});

		const unwatch = extensionSettings.watch(() => {
			cleanupAndAnnotateFromSettings();
		});

		ctx.onInvalidated(() => {
			unwatch();
			observer.disconnect();
		});
	},
});
