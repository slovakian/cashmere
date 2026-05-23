import { accountSnapshot, resolveActiveWage } from "~/lib/account";
import { annotatePage, cleanupLifeCostAnnotations } from "~/lib/annotate";
import { extensionSettings, normalizeExtensionSettings } from "~/lib/settings";

export default defineContentScript({
	matches: ["http://*/*", "https://*/*"],
	runAt: "document_idle",
	main(ctx) {
		const annotateIfReady = async () => {
			if (document.body == null) return;
			const settings = normalizeExtensionSettings(await extensionSettings.getValue());
			const snapshot = await accountSnapshot.getValue();
			if (!settings.enabled) return;
			const resolved = resolveActiveWage(settings, snapshot);
			if (resolved.source === "unavailable" || resolved.hourlyRate <= 0) return;
			annotatePage(document.body, resolved.hourlyRate, resolved.currency);
		};

		const cleanupAndAnnotate = async () => {
			if (document.body == null) return;
			cleanupLifeCostAnnotations(document.body);
			await annotateIfReady();
		};

		void cleanupAndAnnotate();

		ctx.addEventListener(window, "wxt:locationchange", () => {
			void cleanupAndAnnotate();
		});

		const observer = new MutationObserver(() => {
			void annotateIfReady();
		});
		observer.observe(document.documentElement, {
			subtree: true,
			childList: true,
			characterData: true,
		});

		const unwatchSettings = extensionSettings.watch(() => {
			void cleanupAndAnnotate();
		});
		const unwatchSnapshot = accountSnapshot.watch(() => {
			void cleanupAndAnnotate();
		});

		ctx.onInvalidated(() => {
			unwatchSettings();
			unwatchSnapshot();
			observer.disconnect();
		});
	},
});
