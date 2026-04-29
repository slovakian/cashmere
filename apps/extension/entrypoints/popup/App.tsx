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
import {
	NativeSelect,
	NativeSelectOptGroup,
	NativeSelectOption,
} from "@wageslav3/ui/components/native-select";
import { ToggleGroup, ToggleGroupItem } from "@wageslav3/ui/components/toggle-group";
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
						<NativeSelect
							id="currency-code"
							value={currencyCode}
							disabled={!ready}
							size="sm"
							className="w-full"
							onChange={(event) => onCurrencyChange(event.currentTarget.value)}
						>
							<NativeSelectOptGroup label="Popular">
								{POPULAR_CURRENCY_OPTIONS.map((option) => (
									<NativeSelectOption key={option.code} value={option.code}>
										{option.code} - {option.name}
									</NativeSelectOption>
								))}
							</NativeSelectOptGroup>
							<NativeSelectOptGroup label="All currencies">
								{ALPHABETICAL_CURRENCY_OPTIONS.map((option) => (
									<NativeSelectOption key={option.code} value={option.code}>
										{option.code} - {option.name}
									</NativeSelectOption>
								))}
							</NativeSelectOptGroup>
						</NativeSelect>
					</div>
				</div>

				<div className="flex flex-col gap-1.5">
					<Label id="theme-mode-label">Appearance</Label>
					<ToggleGroup
						value={[themeMode]}
						onValueChange={(values) => {
							const next = values[0];
							if (next === "light" || next === "dark" || next === "system") {
								onThemeModeChange(next);
							}
						}}
						disabled={!ready}
						variant="outline"
						spacing={0}
						className="w-full"
						aria-labelledby="theme-mode-label"
					>
						{themeOptions.map((option) => (
							<ToggleGroupItem
								key={option.value}
								value={option.value}
								size="sm"
								className="min-w-0 flex-1 text-xs"
							>
								{option.label}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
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
