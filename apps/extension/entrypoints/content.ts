import { annotatePage, cleanupLifeCostAnnotations } from "~/lib/annotate";
import { extensionSettings } from "~/lib/settings";
import { WAGE_PER_HOUR } from "~/lib/wage";

export default defineContentScript({
	matches: ["http://*/*", "https://*/*"],
	runAt: "document_idle",
	main(ctx) {
		const annotateIfEnabled = () => {
			if (document.body == null) {
				return;
			}

			void extensionSettings.getValue().then((settings) => {
				if (!settings.enabled) {
					return;
				}

				annotatePage(document.body!, WAGE_PER_HOUR);
			});
		};

		const cleanupAndAnnotateFromSettings = () => {
			if (document.body == null) {
				return;
			}

			void extensionSettings.getValue().then((settings) => {
				cleanupLifeCostAnnotations(document.body!);

				if (!settings.enabled) {
					return;
				}

				annotatePage(document.body!, WAGE_PER_HOUR);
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
