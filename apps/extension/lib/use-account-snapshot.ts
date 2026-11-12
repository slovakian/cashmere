import { useEffect, useState } from "react";
import { browser } from "wxt/browser";

import { accountSnapshot } from "./account";
import type { AccountSnapshot } from "./account";

export function useAccountSnapshot(): AccountSnapshot | null {
	const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
	useEffect(() => {
		void accountSnapshot.getValue().then(setSnapshot);

		const unwatch = accountSnapshot.watch((next) => {
			setSnapshot(next);
		});

		void browser.runtime
			.sendMessage({ type: "refresh-snapshot" })
			.catch(() => {});

		return () => {
			unwatch();
		};
	}, []);

	return snapshot;
}
