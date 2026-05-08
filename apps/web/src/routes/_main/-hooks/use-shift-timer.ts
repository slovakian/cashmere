import { useCallback, useEffect, useMemo, useState } from "react";

import { CURRENCIES, STORAGE_KEY } from "../-lib/constants";

export function useShiftTimer() {
	const [hourlyWage, setHourlyWage] = useState("25");
	const [currency, setCurrency] = useState("USD");
	const [elapsedMs, setElapsedMs] = useState(0);
	const [startedAt, setStartedAt] = useState<number | null>(null);
	const [now, setNow] = useState(() => Date.now());
	const [hasLoadedPreferences, setHasLoadedPreferences] = useState(false);

	const isRunning = startedAt !== null;
	const activeElapsedMs = elapsedMs + (startedAt === null ? 0 : now - startedAt);
	const hourlyRate = Math.max(0, Number.parseFloat(hourlyWage) || 0);
	const earnings = (hourlyRate * activeElapsedMs) / 3_600_000;

	const moneyFormatter = useMemo(
		() =>
			new Intl.NumberFormat("en", {
				style: "currency",
				currency,
				maximumFractionDigits: currency === "JPY" ? 0 : 2,
			}),
		[currency],
	);

	useEffect(() => {
		const savedPreferences = window.localStorage.getItem(STORAGE_KEY);

		if (savedPreferences) {
			try {
				const preferences = JSON.parse(savedPreferences) as {
					hourlyWage?: unknown;
					currency?: unknown;
				};

				if (typeof preferences.hourlyWage === "string") {
					setHourlyWage(preferences.hourlyWage);
				}

				if (
					typeof preferences.currency === "string" &&
					CURRENCIES.some(({ code }) => code === preferences.currency)
				) {
					setCurrency(preferences.currency);
				}
			} catch {
				window.localStorage.removeItem(STORAGE_KEY);
			}
		}

		setHasLoadedPreferences(true);
	}, []);

	useEffect(() => {
		if (!hasLoadedPreferences) {
			return;
		}

		window.localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				hourlyWage,
				currency,
			}),
		);
	}, [currency, hasLoadedPreferences, hourlyWage]);

	useEffect(() => {
		if (!isRunning) {
			return;
		}

		const intervalId = window.setInterval(() => {
			setNow(Date.now());
		}, 250);

		return () => {
			window.clearInterval(intervalId);
		};
	}, [isRunning]);

	const startTimer = useCallback(() => {
		if (isRunning) {
			return;
		}

		setStartedAt(Date.now());
		setNow(Date.now());
	}, [isRunning]);

	const pauseTimer = useCallback(() => {
		if (startedAt === null) {
			return;
		}

		setElapsedMs((current) => current + Date.now() - startedAt);
		setStartedAt(null);
		setNow(Date.now());
	}, [startedAt]);

	const resetTimer = useCallback(() => {
		setElapsedMs(0);
		setStartedAt(null);
		setNow(Date.now());
	}, []);

	return {
		hourlyWage,
		setHourlyWage,
		currency,
		setCurrency,
		isRunning,
		activeElapsedMs,
		earnings,
		moneyFormatter,
		startTimer,
		pauseTimer,
		resetTimer,
	};
}
