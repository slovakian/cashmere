import { useCallback, useEffect, useState } from "react";

import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@wageslav3/ui/components/card";
import { Checkbox } from "@wageslav3/ui/components/checkbox";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldTitle,
} from "@wageslav3/ui/components/field";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
	InputGroupText,
} from "@wageslav3/ui/components/input-group";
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
		const media = globalThis.matchMedia("(prefers-color-scheme: dark)");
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
	const currencyInputToken = getCurrencyInputToken(currency);

	const themeOptions: { value: ThemeMode; label: string }[] = [
		{ value: "light", label: "Light" },
		{ value: "dark", label: "Dark" },
		{ value: "system", label: "System" },
	];

	return (
		<Card size="sm" className="w-[22rem] rounded-none border-0 shadow-none ring-0">
			<CardHeader className="gap-1.5">
				<CardTitle className="text-xl font-mono">WageSlav3</CardTitle>
				<CardDescription>
					Convert prices into work time using your hourly wage in{" "}
					<code className="bg-muted rounded-sm px-1 py-px text-[0.6875rem]">{currency.code}</code>.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<FieldGroup className="gap-4">
					<FieldLabel className="block cursor-pointer">
						<Field
							orientation="horizontal"
							data-disabled={!ready ? true : undefined}
							className={`rounded-lg border p-3 transition-colors ${enabled ? "border-primary" : ""}`}
						>
							<Checkbox
								id="life-cost-enabled"
								name="life-cost-enabled"
								checked={enabled}
								disabled={!ready}
								onCheckedChange={(checkedValue: boolean | "mixed") =>
									onEnabledChange(checkedValue === true)
								}
							/>
							<FieldContent>
								<FieldTitle>Enable Life Cost</FieldTitle>
								<FieldDescription className="text-xs">
									Swap matched prices for the time they cost you.
								</FieldDescription>
							</FieldContent>
						</Field>
					</FieldLabel>

					<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3">
						<Field data-disabled={!ready ? true : undefined}>
							<FieldLabel htmlFor="hourly-rate">Hourly wage</FieldLabel>
							<InputGroup>
								<InputGroupInput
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
								<InputGroupAddon align="inline-start" aria-hidden="true">
									<InputGroupText className="min-w-4 justify-center">
										{currencyInputToken}
									</InputGroupText>
								</InputGroupAddon>
								<InputGroupAddon align="inline-end" aria-hidden="true">
									<InputGroupText className="text-xs">/hr</InputGroupText>
								</InputGroupAddon>
							</InputGroup>
						</Field>

						<Field data-disabled={!ready ? true : undefined}>
							<FieldLabel htmlFor="currency-code">Currency</FieldLabel>
							<NativeSelect
								id="currency-code"
								value={currencyCode}
								disabled={!ready}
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
						</Field>
					</div>

					<Field data-disabled={!ready ? true : undefined}>
						<FieldTitle id="theme-mode-label">Appearance</FieldTitle>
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
						<FieldDescription className="text-xs">
							System matches your OS or browser light/dark setting.
						</FieldDescription>
					</Field>
				</FieldGroup>
			</CardContent>
			<CardFooter className="text-muted-foreground rounded-none text-xs">{v1Disclaimer}</CardFooter>
		</Card>
	);
}

function getCurrencyInputToken(currency: { code: string; symbols: string[] }) {
	const compactSymbol = currency.symbols.find(
		(symbol) => symbol.toUpperCase() !== currency.code && [...symbol].length <= 3,
	);

	return compactSymbol ?? "¤";
}

const v1Disclaimer = "Floored minutes. Prices are matched in your selected currency only.";
