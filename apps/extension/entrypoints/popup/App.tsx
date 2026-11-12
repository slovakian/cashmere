import { useCallback, useEffect, useState } from "react";
import { browser } from "wxt/browser";

import type { AccountSnapshotJob } from "@wagesav3/schemas";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@wagesav3/ui/components/card";
import { Checkbox } from "@wagesav3/ui/components/checkbox";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldTitle,
} from "@wagesav3/ui/components/field";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
	InputGroupText,
} from "@wagesav3/ui/components/input-group";
import {
	NativeSelect,
	NativeSelectOptGroup,
	NativeSelectOption,
} from "@wagesav3/ui/components/native-select";
import {
	ToggleGroup,
	ToggleGroupItem,
} from "@wagesav3/ui/components/toggle-group";
import { resolveActiveWage } from "~/lib/account";
import {
	ALPHABETICAL_CURRENCY_OPTIONS,
	POPULAR_CURRENCY_OPTIONS,
	getCurrencyOption,
} from "~/lib/currencies";
import { effectiveHourlyRate } from "~/lib/effective-rate";
import { manageJobsUrl, signInUrl } from "~/lib/extension-origin";
import {
	DEFAULT_HOURLY_RATE,
	extensionSettings,
	normalizeExtensionSettings,
} from "~/lib/settings";
import type { ThemeMode } from "~/lib/settings";
import { applyThemeToDocument } from "~/lib/theme";
import { useAccountSnapshot } from "~/lib/use-account-snapshot";

function formatRate(job: AccountSnapshotJob): string {
	const rate = effectiveHourlyRate(job);

	if (!rate) {
		return "—";
	}

	const formatted = rate.hourlyRate.toFixed(2);

	return job.wageType === "SALARY"
		? `${formatted}/hr effective`
		: `${formatted}/hr`;
}

export default function App() {
	const [ready, setReady] = useState(false);
	const [enabled, setEnabled] = useState(true);
	const [hourlyRate, setHourlyRate] = useState(DEFAULT_HOURLY_RATE);
	const [wageInput, setWageInput] = useState(String(DEFAULT_HOURLY_RATE));
	const [currencyCode, setCurrencyCode] = useState("USD");
	const [themeMode, setThemeMode] = useState<ThemeMode>("dark");
	const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

	const snapshot = useAccountSnapshot();
	const signedIn = snapshot != null;

	useEffect(() => {
		void extensionSettings.getValue().then((storedSettings) => {
			const settings = normalizeExtensionSettings(storedSettings);
			setEnabled(settings.enabled);
			setHourlyRate(settings.hourlyRate);
			setWageInput(String(settings.hourlyRate));
			setCurrencyCode(settings.currencyCode);
			setThemeMode(settings.themeMode);
			setSelectedJobId(settings.selectedJobId);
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

		return () => {
			media.removeEventListener("change", onChange);
		};
	}, [ready, themeMode]);

	const persist = useCallback(
		async (next: {
			enabled?: boolean;
			hourlyRate?: number;
			currencyCode?: string;
			themeMode?: ThemeMode;
			selectedJobId?: string | null;
		}) => {
			const current = normalizeExtensionSettings(
				await extensionSettings.getValue()
			);

			await extensionSettings.setValue(
				normalizeExtensionSettings({
					enabled: next.enabled ?? current.enabled,
					hourlyRate: next.hourlyRate ?? current.hourlyRate,
					currencyCode: next.currencyCode ?? current.currencyCode,
					themeMode: next.themeMode ?? current.themeMode,
					selectedJobId:
						next.selectedJobId === undefined
							? current.selectedJobId
							: next.selectedJobId,
				})
			);
		},
		[]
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
		if (
			wageInput.trim().length === 0 ||
			!Number.isFinite(Number.parseFloat(wageInput))
		) {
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

	const onSelectedJobChange = (nextId: string | null) => {
		setSelectedJobId(nextId);
		void persist({ selectedJobId: nextId });
	};

	// Derive UI state
	const selectedJob =
		snapshot && selectedJobId
			? (snapshot.jobs.find((j) => j.id === selectedJobId) ?? null)
			: null;

	const lockedToJob = selectedJob != null;

	const resolved = resolveActiveWage(
		{ hourlyRate, currencyCode, selectedJobId },
		snapshot
	);

	const displayedCurrency = lockedToJob ? selectedJob.currency : currencyCode;

	const displayedRate = lockedToJob
		? (() => {
				const r = effectiveHourlyRate(selectedJob);

				return r ? r.hourlyRate.toFixed(2) : "";
			})()
		: wageInput;

	const currency = getCurrencyOption(displayedCurrency);
	const currencyInputToken = getCurrencyInputToken(currency);

	const themeOptions: { value: ThemeMode; label: string }[] = [
		{ value: "light", label: "Light" },
		{ value: "dark", label: "Dark" },
		{ value: "system", label: "System" },
	];

	return (
		<Card
			size="sm"
			className="w-[22rem] rounded-none border-0 shadow-none ring-0"
		>
			<CardHeader className="gap-1.5">
				<CardTitle className="font-mono text-xl">WageSav3</CardTitle>
				<CardDescription>
					Convert prices into work time using your hourly wage in{" "}
					<code className="bg-muted rounded-sm px-1 py-px text-[0.6875rem]">
						{currency.code}
					</code>
					.
				</CardDescription>
			</CardHeader>
			<CardContent>
				{/* Account section */}
				{!signedIn && (
					<div className="mb-4 flex flex-col gap-1.5">
						<button
							type="button"
							onClick={() => void browser.tabs.create({ url: signInUrl() })}
							className="border-border text-foreground hover:bg-accent flex w-full items-center justify-center rounded-md border px-3 py-2 text-sm font-medium transition-colors"
						>
							Sign in to WageSav3
						</button>
						<p className="text-muted-foreground text-center text-xs">
							Sign in to use your real job&apos;s wage.
						</p>
					</div>
				)}

				{signedIn && snapshot.jobs.length === 0 && (
					<div className="mb-4 flex flex-col gap-2">
						<div className="flex items-center justify-between">
							<p className="text-muted-foreground truncate font-mono text-xs">
								{snapshot.user.email}
							</p>
						</div>
						<div className="border-border rounded-md border p-3">
							<p className="text-muted-foreground mb-2 text-xs">
								Create a job to use your real wage.
							</p>
							<button
								type="button"
								onClick={() =>
									void browser.tabs.create({ url: manageJobsUrl() })
								}
								className="border-border text-foreground hover:bg-accent flex w-full items-center justify-center rounded-md border px-3 py-2 text-sm font-medium transition-colors"
							>
								Create a job on WageSav3 →
							</button>
						</div>
					</div>
				)}

				{signedIn && snapshot.jobs.length > 0 && (
					<div className="mb-4 flex flex-col gap-2">
						<div className="flex items-center justify-between">
							<p className="text-muted-foreground truncate font-mono text-xs">
								{snapshot.user.email}
							</p>
						</div>
						<Field>
							<FieldLabel htmlFor="job-picker">Active job</FieldLabel>
							<NativeSelect
								id="job-picker"
								value={selectedJobId ?? ""}
								className="w-full"
								onChange={(event) => {
									const val = event.currentTarget.value;
									onSelectedJobChange(val === "" ? null : val);
								}}
							>
								<NativeSelectOption value="">
									No job (set wage manually)
								</NativeSelectOption>
								{snapshot.jobs.map((job) => (
									<NativeSelectOption key={job.id} value={job.id}>
										{job.name} — {formatRate(job)}
									</NativeSelectOption>
								))}
							</NativeSelect>
						</Field>
						<button
							type="button"
							onClick={() => void browser.tabs.create({ url: manageJobsUrl() })}
							className="text-muted-foreground hover:text-foreground self-start text-xs transition-colors"
						>
							Manage on WageSav3 →
						</button>
					</div>
				)}

				<FieldGroup className="gap-4">
					<FieldLabel className="block cursor-pointer">
						<Field
							orientation="horizontal"
							data-disabled={ready ? undefined : true}
							className={`rounded-lg border p-3 transition-colors ${enabled ? "border-primary" : ""}`}
						>
							<Checkbox
								id="life-cost-enabled"
								name="life-cost-enabled"
								checked={enabled}
								disabled={!ready}
								onCheckedChange={(checkedValue: boolean | "mixed") => {
									onEnabledChange(checkedValue === true);
								}}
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
						<Field data-disabled={!ready || lockedToJob ? true : undefined}>
							<FieldLabel htmlFor="hourly-rate">Hourly wage</FieldLabel>
							{lockedToJob && resolved.source === "unavailable" && (
								<div className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border p-2 text-xs">
									That job is unavailable. Pick another or set your wage
									manually.
								</div>
							)}
							<InputGroup>
								<InputGroupInput
									id="hourly-rate"
									type="number"
									min="0.01"
									step="0.01"
									inputMode="decimal"
									value={displayedRate}
									disabled={!ready || lockedToJob}
									onBlur={onWageBlur}
									onChange={(event) => {
										onWageChange(event.currentTarget.value);
									}}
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
							{lockedToJob && (
								<p className="text-muted-foreground text-xs">
									Edit on WageSav3.
								</p>
							)}
						</Field>

						<Field data-disabled={!ready || lockedToJob ? true : undefined}>
							<FieldLabel htmlFor="currency-code">Currency</FieldLabel>
							<NativeSelect
								id="currency-code"
								value={displayedCurrency}
								disabled={!ready || lockedToJob}
								className="w-full"
								onChange={(event) => {
									onCurrencyChange(event.currentTarget.value);
								}}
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

					<Field data-disabled={ready ? undefined : true}>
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
			<CardFooter className="text-muted-foreground rounded-none text-xs">
				{v1Disclaimer}
			</CardFooter>
		</Card>
	);
}

function getCurrencyInputToken(currency: { code: string; symbols: string[] }) {
	const compactSymbol = currency.symbols.find(
		(symbol) => symbol.toUpperCase() !== currency.code && symbol.length <= 3
	);

	return compactSymbol ?? "¤";
}

const v1Disclaimer =
	"Floored minutes. Prices are matched in your selected currency only.";
