import { useSetAtom } from "jotai";
import { useEffect } from "react";

import {
	ANIMATION_DELAY,
	ANIMATION_HOLD_DURATION,
	ANIMATION_PEAK,
	ANIMATION_PHASE1_DURATION,
	ANIMATION_PHASE2_DURATION,
	ANIMATION_SETTLE,
	ANIMATION_START,
	COOKIE_NAME,
	ENABLE_INTRO_COOKIE,
	hourlyWageAtom,
} from "../-store/wage-atom";

function easeInOut(t: number): number {
	return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function lerp(a: number, b: number, t: number): number {
	return Math.round(a + (b - a) * t);
}

export function useIntroAnimation() {
	const setWage = useSetAtom(hourlyWageAtom);

	useEffect(() => {
		if (ENABLE_INTRO_COOKIE && document.cookie.includes(`${COOKIE_NAME}=1`)) {
			return;
		}

		const TOTAL =
			ANIMATION_DELAY +
			ANIMATION_PHASE1_DURATION +
			ANIMATION_HOLD_DURATION +
			ANIMATION_PHASE2_DURATION;

		setWage(ANIMATION_START);
		const origin = performance.now();
		let rafId: number;

		const tick = (now: number) => {
			const elapsed = now - origin;

			if (elapsed < ANIMATION_DELAY) {
				// Waiting to start
			} else if (elapsed < ANIMATION_DELAY + ANIMATION_PHASE1_DURATION) {
				const t = (elapsed - ANIMATION_DELAY) / ANIMATION_PHASE1_DURATION;
				setWage(lerp(ANIMATION_START, ANIMATION_PEAK, easeInOut(t)));
			} else if (
				elapsed <
				ANIMATION_DELAY + ANIMATION_PHASE1_DURATION + ANIMATION_HOLD_DURATION
			) {
				setWage(ANIMATION_PEAK);
			} else if (elapsed < TOTAL) {
				const t =
					(elapsed -
						ANIMATION_DELAY -
						ANIMATION_PHASE1_DURATION -
						ANIMATION_HOLD_DURATION) /
					ANIMATION_PHASE2_DURATION;

				setWage(lerp(ANIMATION_PEAK, ANIMATION_SETTLE, easeInOut(t)));
			} else {
				setWage(ANIMATION_SETTLE);

				if (ENABLE_INTRO_COOKIE) {
					// oxlint-disable-next-line unicorn/no-document-cookie -- no Cookie Store in all target browsers; single intro flag
					document.cookie = `${COOKIE_NAME}=1; max-age=31536000; path=/; SameSite=Lax`;
				}

				return;
			}

			rafId = requestAnimationFrame(tick);
		};

		rafId = requestAnimationFrame(tick);

		return () => {
			cancelAnimationFrame(rafId);
		};
	}, [setWage]);
}
