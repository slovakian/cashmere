import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";

import { refreshAndSeed } from "../lib/background-handlers";

export default defineBackground(() => {
	// svc-register-listeners-synchronously: register at module load, do async work inside.
	browser.runtime.onInstalled.addListener(() => {
		void refreshAndSeed();
	});
	browser.runtime.onStartup.addListener(() => {
		void refreshAndSeed();
	});

	browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
		if (typeof message !== "object" || message == null) {
			return false;
		}

		// SAFETY: Non-objects are rejected above; runtime messages carry a `type` field.
		const { type } = message as { type?: unknown };

		if (type === "account-changed" || type === "refresh-snapshot") {
			refreshAndSeed()
				.then(() => {
					sendResponse({ ok: true });
				})
				.catch(() => {
					sendResponse({ ok: false });
				});

			return true; // msg-return-true-for-async
		}

		return false;
	});
});
