import { accountSnapshot, resolveActiveWage } from "~/lib/account";
import type { AccountSnapshot } from "~/lib/account";
import { computeBadgeContent } from "~/lib/engine/badge";
import type { CurrencyResolveContext } from "~/lib/engine/currency-resolver";
import { createEngineController } from "~/lib/engine/engine-controller";
import type { EngineController } from "~/lib/engine/engine-controller";
import { BUNDLED_FX, mergeFxOverrides } from "~/lib/engine/fx-table";
import type { PriceMatch } from "~/lib/engine/price-detector";
import {
	DEFAULT_EXTENSION_SETTINGS,
	extensionSettings,
	normalizeExtensionSettings,
} from "~/lib/settings";
import type { ExtensionSettings } from "~/lib/settings";

export default defineContentScript({
	matches: ["http://*/*", "https://*/*"],
	runAt: "document_idle",
	main(ctx) {
		let settings: ExtensionSettings = DEFAULT_EXTENSION_SETTINGS;
		let snapshot: AccountSnapshot | null = null;
		let controller: EngineController | null = null;

		const { hostname } = location;
		const tld = hostname.split(".").pop() ?? null;

		const isDomainBlocked = (): boolean =>
			settings.blockedDomains.some(
				(domain) => hostname === domain || hostname.endsWith(`.${domain}`)
			);

		const resolveContext = (): CurrencyResolveContext => ({
			globalDefault: resolveActiveWage(settings, snapshot).currency,
			userSymbolDefaults: settings.symbolDefaults,
			pageLocale: document.documentElement.lang || null,
			tld,
		});

		const buildBadge = (match: PriceMatch) => {
			const wage = resolveActiveWage(settings, snapshot);

			return computeBadgeContent(match, {
				wageCurrency: wage.currency,
				hourlyRate: wage.hourlyRate,
				fxTable: mergeFxOverrides(BUNDLED_FX, settings.fxOverrides),
				displayFormat: settings.displayFormat,
				minThreshold: settings.minThreshold,
				convertForeign: settings.convertForeign,
			});
		};

		const shouldRun = (): boolean => {
			if (!settings.enabled || isDomainBlocked()) {
				return false;
			}

			const wage = resolveActiveWage(settings, snapshot);

			return wage.source !== "unavailable" && wage.hourlyRate > 0;
		};

		// Re-read settings/snapshot and (re)build the engine. Full reset on every change
		// gives us the §6.10 cleanup+rescan semantics for free.
		const sync = async () => {
			settings = normalizeExtensionSettings(await extensionSettings.getValue());
			snapshot = await accountSnapshot.getValue();

			controller?.stop();
			controller = null;

			if (document.body == null || !shouldRun()) {
				return;
			}

			controller = createEngineController({
				resolveContext,
				buildBadge,
				root: document.body,
			});
			controller.start();
		};

		void sync();

		const unwatchSettings = extensionSettings.watch(() => void sync());
		const unwatchSnapshot = accountSnapshot.watch(() => void sync());

		ctx.onInvalidated(() => {
			unwatchSettings();
			unwatchSnapshot();
			controller?.stop();
		});
	},
});
