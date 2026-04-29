import { useCallback, useEffect, useState } from "react";

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@wageslav3/ui/components/card";
import { Checkbox } from "@wageslav3/ui/components/checkbox";
import { Input } from "@wageslav3/ui/components/input";
import { Label } from "@wageslav3/ui/components/label";
import { cn } from "@wageslav3/ui/lib/utils";
import {
	ALPHABETICAL_CURRENCY_OPTIONS,
	POPULAR_CURRENCY_OPTIONS,
	getCurrencyOption,
} from "~/lib/currencies";
import {
	DEFAULT_HOURLY_RATE,
	type ThemeMode,
	extensionSettings,
	normalizeExtensionSettings,
} from "~/lib/settings";
import { applyThemeToDocument } from "~/lib/theme";

export default function App() {
	const [ready, setReady] = useState(false);
	const [enabled, setEnabled] = useState(true);
	const [hourlyRate, setHourlyRate] = useState(DEFAULT_HOURLY_RATE);
	const [wageInput, setWageInput] = useState(String(DEFAULT_HOURLY_RATE));
	const [currencyCode, setCurrencyCode] = useState("USD");
	const [themeMode, setThemeMode] = useState<ThemeMode>("dark");

	useEffect(() => {
		void extensionSettings.getValue().then((storedSettings) => {
			const settings = normalizeExtensionSettings(storedSettings);
			setEnabled(settings.enabled);
			setHourlyRate(settings.hourlyRate);
			setWageInput(String(settings.hourlyRate));
			setCurrencyCode(settings.currencyCode);
			setThemeMode(settings.themeMode);
			setReady(true);
		});
	}, []);

	useEffect(() => {
		if (!ready) {
			return;
		}
		applyThemeToDocument(themeMode);
		if (themeMode !== "system") {
			return;
		}
		const media = window.matchMedia("(prefers-color-scheme: dark)");
		const onChange = () => {
			applyThemeToDocument("system");
		};
		media.addEventListener("change", onChange);
		return () => media.removeEventListener("change", onChange);
	}, [ready, themeMode]);

	const persist = useCallback(
		async (next: {
			enabled?: boolean;
			hourlyRate?: number;
			currencyCode?: string;
			themeMode?: ThemeMode;
		}) => {
			const current = normalizeExtensionSettings(await extensionSettings.getValue());
			await extensionSettings.setValue(
				normalizeExtensionSettings({
					enabled: next.enabled ?? current.enabled,
					hourlyRate: next.hourlyRate ?? current.hourlyRate,
					currencyCode: next.currencyCode ?? current.currencyCode,
					themeMode: next.themeMode ?? current.themeMode,
				}),
			);
		},
		[],
	);

	const onEnabledChange = (checked: boolean) => {
		setEnabled(checked);
		void persist({ enabled: checked });
	};

	const onWageChange = (value: string) => {
		setWageInput(value);
		const nextHourlyRate = Number.parseFloat(value);
		if (!Number.isFinite(nextHourlyRate) || nextHourlyRate <= 0) {
			return;
		}
		setHourlyRate(nextHourlyRate);
		void persist({ hourlyRate: nextHourlyRate });
	};

	const onWageBlur = () => {
		if (wageInput.trim().length === 0 || !Number.isFinite(Number.parseFloat(wageInput))) {
			setWageInput(String(hourlyRate));
		}
	};

	const onCurrencyChange = (nextCurrencyCode: string) => {
		const normalizedCurrencyCode = getCurrencyOption(nextCurrencyCode).code;
		setCurrencyCode(normalizedCurrencyCode);
		void persist({ currencyCode: normalizedCurrencyCode });
	};

	const onThemeModeChange = (next: ThemeMode) => {
		setThemeMode(next);
		void persist({ themeMode: next });
	};

	const currency = getCurrencyOption(currencyCode);

	const themeOptions: { value: ThemeMode; label: string }[] = [
		{ value: "light", label: "Light" },
		{ value: "dark", label: "Dark" },
		{ value: "system", label: "System" },
	];

	return (
		<Card className="w-80 border-0 shadow-none">
			<CardHeader>
				<CardTitle>WageSlav3</CardTitle>
				<CardDescription>
					Show how long items take to afford at your hourly wage in{" "}
					<code className="bg-muted rounded-sm px-1 py-px text-[0.6875rem]">{currency.code}</code>.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<label className="flex cursor-pointer items-start gap-2">
					<Checkbox
						checked={enabled}
						disabled={!ready}
						onCheckedChange={(v: boolean | "mixed") => onEnabledChange(v === true)}
					/>
					<span className="flex flex-col gap-0.5">
						<span className="text-xs leading-none font-medium">Enable Life Cost</span>
						<span className="text-muted-foreground text-xs">
							Turn off to show normal prices until you enable again.
						</span>
					</span>
				</label>

				<div className="grid grid-cols-[1fr_1.35fr] gap-2">
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="hourly-rate">Hourly wage</Label>
						<Input
							id="hourly-rate"
							type="number"
							min="0.01"
							step="0.01"
							inputMode="decimal"
							value={wageInput}
							disabled={!ready}
							onBlur={onWageBlur}
							onChange={(event) => onWageChange(event.currentTarget.value)}
						/>
					</div>

					<div className="flex flex-col gap-1.5">
						<Label htmlFor="currency-code">Currency</Label>
						<select
							id="currency-code"
							value={currencyCode}
							disabled={!ready}
							onChange={(event) => onCurrencyChange(event.currentTarget.value)}
							className="border-input focus-visible:border-ring focus-visible:ring-ring/50 disabled:bg-input/50 dark:bg-input/30 h-8 w-full rounded-none border bg-transparent px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-1 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
						>
							<optgroup label="Popular">
								{POPULAR_CURRENCY_OPTIONS.map((option) => (
									<option key={option.code} value={option.code}>
										{option.code} - {option.name}
									</option>
								))}
							</optgroup>
							<optgroup label="All currencies">
								{ALPHABETICAL_CURRENCY_OPTIONS.map((option) => (
									<option key={option.code} value={option.code}>
										{option.code} - {option.name}
									</option>
								))}
							</optgroup>
						</select>
					</div>
				</div>

				<div className="flex flex-col gap-1.5">
					<Label id="theme-mode-label">Appearance</Label>
					<div
						className="border-input flex overflow-hidden rounded-none border"
						role="group"
						aria-labelledby="theme-mode-label"
					>
						{themeOptions.map((option) => (
							<button
								key={option.value}
								type="button"
								disabled={!ready}
								onClick={() => onThemeModeChange(option.value)}
								className={cn(
									"focus-visible:border-ring focus-visible:ring-ring/50 disabled:bg-input/50 dark:bg-input/30 flex-1 px-2 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:z-10 focus-visible:ring-1 disabled:pointer-events-none disabled:opacity-50",
									themeMode === option.value
										? "bg-primary text-primary-foreground"
										: "bg-background hover:bg-muted",
								)}
							>
								{option.label}
							</button>
						))}
					</div>
					<p className="text-muted-foreground text-xs">
						System matches your OS or browser light/dark setting.
					</p>
				</div>

				<p className="text-muted-foreground font-normal">{v1Disclaimer}</p>
			</CardContent>
		</Card>
	);
}

const v1Disclaimer = "Floored minutes. Prices are matched in your selected currency only.";
