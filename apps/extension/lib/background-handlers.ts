import { applyFirstSyncSeed, refreshAccountSnapshot } from "./account";
import { extensionSettings, normalizeExtensionSettings } from "./settings";

export async function refreshAndSeed(): Promise<void> {
	const snapshot = await refreshAccountSnapshot();

	const settings = normalizeExtensionSettings(
		await extensionSettings.getValue()
	);

	const next = applyFirstSyncSeed(settings, snapshot);

	if (next !== settings) {
		await extensionSettings.setValue(next);
	}
}
