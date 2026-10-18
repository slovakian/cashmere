import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";

// Same event name the web app dispatches in features/extension-bridge/notify.ts.
const EVENT_NAME = "wageslav3:auth-changed";

export default defineContentScript({
	matches: [
		"https://wageslav3.procka.org/*",
		"https://wagesav3.procka.org/*",
		"http://localhost:3000/*",
		"http://127.0.0.1:3000/*",
	],
	runAt: "document_start",
	world: "ISOLATED",
	main(ctx) {
		const onEvent = (event: Event) => {
			const detail = (event as CustomEvent<{ kind?: string }>).detail ?? {};
			void browser.runtime
				.sendMessage({ type: "account-changed", kind: detail.kind ?? null })
				.catch(() => {
					// background may be sleeping; install/startup listener will refresh next time.
				});
		};
		ctx.addEventListener(window, EVENT_NAME, onEvent);
	},
});
