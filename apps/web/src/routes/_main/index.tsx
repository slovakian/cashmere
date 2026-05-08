import { Link, createFileRoute } from "@tanstack/react-router";
import { PauseIcon, PlayIcon, RotateCcwIcon, Share2Icon } from "lucide-react";
import { useId } from "react";

import { COUNTRIES, COUNTRY_CODES, formatAmount } from "@wageslav3/ppp";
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

import { useShiftTimer } from "./-hooks/use-shift-timer";
import { ASCII_TITLE } from "./-lib/constants";
import { formatDuration } from "./-lib/format-duration";

export const Route = createFileRoute("/_main/")({
	component: HomeComponent,
});

function HomeComponent() {
	const wageId = useId();
	const countryId = useId();
	const {
		hourlyWage,
		setHourlyWage,
		homeCountry,
		homeCountryCode,
		setHomeCountryCode,
		comparisons,
		isRunning,
		activeElapsedMs,
		earnings,
		moneyFormatter,
		startTimer,
		pauseTimer,
		resetTimer,
	} = useShiftTimer();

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
									<InputGroupAddon align="inline-start">{homeCountry.currency}</InputGroupAddon>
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
								<FieldLabel htmlFor={countryId}>Home country</FieldLabel>
								<NativeSelect
									id={countryId}
									value={homeCountryCode}
									onChange={(event) => {
										setHomeCountryCode(event.target.value);
									}}
								>
									{COUNTRY_CODES.map((code) => (
										<NativeSelectOption key={code} value={code}>
											{COUNTRIES[code]!.name} ({COUNTRIES[code]!.currency})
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

						{comparisons.length > 0 ? (
							<div className="flex flex-col gap-2">
								<p className="text-muted-foreground font-mono text-xs tracking-widest uppercase">
									ppp equivalents
								</p>
								<ul className="grid gap-2 sm:grid-cols-2">
									{comparisons.map((c) => (
										<li
											key={c.toCountry.code}
											className="bg-muted/40 flex items-baseline justify-between rounded-xl p-3"
										>
											<span className="font-mono text-xs tracking-wider uppercase">
												{c.toCountry.name}
											</span>
											<span className="font-mono text-lg tracking-tight">
												{formatAmount(c.toAmount, c.toCountry)}
											</span>
										</li>
									))}
								</ul>
							</div>
						) : null}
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
