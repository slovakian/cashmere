import { useCallback, useEffect, useMemo, useState } from "react";

import {
	type ConversionResult,
	COUNTRIES,
	convertPpp,
	countryForCurrency,
	createMoneyFormatter,
	getCountry,
} from "@wageslav3/ppp";

import { DEFAULT_COMPARISON_COUNTRIES, DEFAULT_HOME_COUNTRY, STORAGE_KEY } from "../-lib/constants";

interface StoredPreferences {
	hourlyWage?: unknown;
	homeCountry?: unknown;
	comparisonCountries?: unknown;
	currency?: unknown; // legacy
}

export function useShiftTimer() {
	const [hourlyWage, setHourlyWage] = useState("25");
	const [homeCountryCode, setHomeCountryCode] = useState<string>(DEFAULT_HOME_COUNTRY);
	const [comparisonCountryCodes, setComparisonCountryCodes] = useState<string[]>(() => [
		...DEFAULT_COMPARISON_COUNTRIES,
	]);
	const [elapsedMs, setElapsedMs] = useState(0);
	const [startedAt, setStartedAt] = useState<number | null>(null);
	const [now, setNow] = useState(() => Date.now());
	const [hasLoadedPreferences, setHasLoadedPreferences] = useState(false);

	const isRunning = startedAt !== null;
	const activeElapsedMs = elapsedMs + (startedAt === null ? 0 : now - startedAt);
	const hourlyRate = Math.max(0, Number.parseFloat(hourlyWage) || 0);
	const earnings = (hourlyRate * activeElapsedMs) / 3_600_000;

	const homeCountry = getCountry(homeCountryCode) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!;

	const moneyFormatter = useMemo(() => createMoneyFormatter(homeCountry), [homeCountry]);

	const comparisons = useMemo<ConversionResult[]>(() => {
		const results: ConversionResult[] = [];
		for (const code of comparisonCountryCodes) {
			const target = getCountry(code);
			if (!target || target.code === homeCountry.code) continue;
			results.push(convertPpp(earnings, homeCountry, target));
		}
		return results;
	}, [comparisonCountryCodes, earnings, homeCountry]);

	useEffect(() => {
		const saved = window.localStorage.getItem(STORAGE_KEY);

		if (saved) {
			try {
				const prefs = JSON.parse(saved) as StoredPreferences;

				if (typeof prefs.hourlyWage === "string") {
					setHourlyWage(prefs.hourlyWage);
				}

				if (typeof prefs.homeCountry === "string" && getCountry(prefs.homeCountry)) {
					setHomeCountryCode(prefs.homeCountry);
				} else if (typeof prefs.currency === "string") {
					const migrated = countryForCurrency(prefs.currency);
					if (migrated) setHomeCountryCode(migrated.code);
				}

				if (
					Array.isArray(prefs.comparisonCountries) &&
					prefs.comparisonCountries.every((c): c is string => typeof c === "string")
				) {
					setComparisonCountryCodes(prefs.comparisonCountries.filter((c) => getCountry(c)));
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
				homeCountry: homeCountryCode,
				comparisonCountries: comparisonCountryCodes,
			}),
		);
	}, [comparisonCountryCodes, hasLoadedPreferences, homeCountryCode, hourlyWage]);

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
		homeCountry,
		homeCountryCode,
		setHomeCountryCode,
		comparisonCountryCodes,
		setComparisonCountryCodes,
		comparisons,
		isRunning,
		activeElapsedMs,
		earnings,
		moneyFormatter,
		startTimer,
		pauseTimer,
		resetTimer,
	};
}
