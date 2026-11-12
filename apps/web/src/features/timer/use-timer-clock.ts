import { useEffect } from "react";

import { useIsRunning } from "./store/selectors";
import { useTimerStore } from "./timer-provider";

/**
 * Bumps the store clock every 250ms while a session is live (including while
 * on break, so break time visibly accrues). Mount once near the timer UI.
 */
export function useTimerClock() {
	const isRunning = useIsRunning();
	const tick = useTimerStore((s) => s.tick);

	useEffect(() => {
		if (!isRunning) {
			return;
		}

		tick();
		const id = window.setInterval(tick, 250);

		return () => {
			window.clearInterval(id);
		};
	}, [isRunning, tick]);
}
