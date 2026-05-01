import { Link, createFileRoute } from "@tanstack/react-router";
import { PauseIcon, PlayIcon, RotateCcwIcon, Share2Icon } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";

import { Button } from "@wageslav3/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@wageslav3/ui/components/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@wageslav3/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@wageslav3/ui/components/input-group";
import { NativeSelect, NativeSelectOption } from "@wageslav3/ui/components/native-select";
import { Separator } from "@wageslav3/ui/components/separator";

export const Route = createFileRoute("/_app/")({
	component: HomeComponent,
});

const ASCII_TITLE = String.raw`
 __        __               ____  _                 
 \ \      / /_ _  __ _  ___/ ___|| | __ ___   _____ 
  \ \ /\ / / _\` |/ _\` |/ _ \___ \| |/ _\` \ \ / / _ \
   \ V  V / (_| | (_| |  __/___) | | (_| |\ V /  __/
    \_/\_/ \__,_|\__, |\___|____/|_|\__,_| \_/ \___|
                 |___/                               
`
	.replace(/^\n/, "")
	.trimEnd();

const STORAGE_KEY = "wageslave.timer.preferences";

const CURRENCIES = [
	{ code: "USD", label: "USD" },
	{ code: "EUR", label: "EUR" },
	{ code: "GBP", label: "GBP" },
	{ code: "CAD", label: "CAD" },
	{ code: "AUD", label: "AUD" },
	{ code: "JPY", label: "JPY" },
] as const;

function formatDuration(totalMilliseconds: number) {
	const totalSeconds = Math.floor(totalMilliseconds / 1000);
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;

	return [hours, minutes, seconds].map((part) => part.toString().padStart(2, "0")).join(":");
}

function HomeComponent() {
	const wageId = useId();
	const currencyId = useId();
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

	function startTimer() {
		if (isRunning) {
			return;
		}

		setStartedAt(Date.now());
		setNow(Date.now());
	}

	function pauseTimer() {
		if (startedAt === null) {
			return;
		}

		setElapsedMs((currentElapsedMs) => currentElapsedMs + Date.now() - startedAt);
		setStartedAt(null);
		setNow(Date.now());
	}

	function resetTimer() {
		setElapsedMs(0);
		setStartedAt(null);
		setNow(Date.now());
	}

	return (
		<div className="flex flex-col gap-6 pb-10">
			<section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
				<Card className="overflow-hidden">
					<CardHeader className="gap-5">
						<pre className="text-primary bg-muted/40 overflow-x-auto rounded-xl p-4 font-mono text-[0.46rem] leading-tight sm:text-[0.62rem] lg:text-[0.7rem]">
							{ASCII_TITLE}
						</pre>
						<div className="flex flex-col gap-3">
							<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
								earnings clock / browser context
							</p>
							<CardTitle className="max-w-3xl text-4xl tracking-tight text-balance sm:text-5xl">
								Know what your time is worth while it is happening.
							</CardTitle>
							<CardDescription className="max-w-2xl text-base leading-relaxed">
								WageSlave turns a wage and a running shift timer into a live money counter. It is
								the simplest version of the product loop: track time, watch earnings move, then use
								the extension to translate prices into work time.
							</CardDescription>
						</div>
					</CardHeader>
					<CardFooter className="flex flex-wrap gap-2">
						<Button type="button" onClick={startTimer} disabled={isRunning}>
							<PlayIcon data-icon="inline-start" />
							Start earning
						</Button>
						<Button render={<Link to="/extension" />} variant="outline">
							<Share2Icon data-icon="inline-start" />
							Get extension
						</Button>
					</CardFooter>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle className="font-mono">Shift Console</CardTitle>
						<CardDescription>Set an hourly wage, pick a currency, and clock in.</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-5">
						<FieldGroup>
							<Field>
								<FieldLabel htmlFor={wageId}>Hourly wage</FieldLabel>
								<InputGroup>
									<InputGroupAddon align="inline-start">{currency}</InputGroupAddon>
									<InputGroupInput
										id={wageId}
										inputMode="decimal"
										min="0"
										name="hourly-wage"
										placeholder="25"
										type="number"
										value={hourlyWage}
										onChange={(event) => {
											setHourlyWage(event.target.value);
										}}
									/>
								</InputGroup>
								<FieldDescription>
									Saved locally in this browser for quick testing.
								</FieldDescription>
							</Field>

							<Field>
								<FieldLabel htmlFor={currencyId}>Currency</FieldLabel>
								<NativeSelect
									id={currencyId}
									value={currency}
									onChange={(event) => {
										setCurrency(event.target.value);
									}}
								>
									{CURRENCIES.map(({ code, label }) => (
										<NativeSelectOption key={code} value={code}>
											{label}
										</NativeSelectOption>
									))}
								</NativeSelect>
							</Field>
						</FieldGroup>

						<Separator />

						<div className="grid gap-3 sm:grid-cols-2">
							<div className="bg-muted/40 rounded-xl p-4">
								<p className="text-muted-foreground font-mono text-xs tracking-widest uppercase">
									elapsed
								</p>
								<p className="font-mono text-3xl tracking-tight">
									{formatDuration(activeElapsedMs)}
								</p>
							</div>
							<div className="bg-muted/40 rounded-xl p-4">
								<p className="text-muted-foreground font-mono text-xs tracking-widest uppercase">
									earned
								</p>
								<p className="font-mono text-3xl tracking-tight">
									{moneyFormatter.format(earnings)}
								</p>
							</div>
						</div>
					</CardContent>
					<CardFooter className="flex flex-wrap gap-2">
						{isRunning ? (
							<Button type="button" onClick={pauseTimer}>
								<PauseIcon data-icon="inline-start" />
								Stop
							</Button>
						) : (
							<Button type="button" onClick={startTimer}>
								<PlayIcon data-icon="inline-start" />
								Start
							</Button>
						)}
						<Button type="button" variant="outline" onClick={resetTimer}>
							<RotateCcwIcon data-icon="inline-start" />
							Reset
						</Button>
					</CardFooter>
				</Card>
			</section>

			<section className="grid gap-4 md:grid-cols-3">
				{[
					[
						"01",
						"Track the shift",
						"Start the timer when work starts and keep your earnings visible.",
					],
					[
						"02",
						"Price time honestly",
						"The extension turns online prices into the work time needed to buy them.",
					],
					[
						"03",
						"Compare value",
						"PPP comparisons can show how far the same earnings go elsewhere.",
					],
				].map(([step, title, description]) => (
					<Card key={step}>
						<CardHeader>
							<p className="text-muted-foreground font-mono text-xs">/{step}</p>
							<CardTitle>{title}</CardTitle>
							<CardDescription>{description}</CardDescription>
						</CardHeader>
					</Card>
				))}
			</section>
		</div>
	);
}
