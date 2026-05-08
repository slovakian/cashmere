import { createFileRoute } from "@tanstack/react-router";
import { PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { useId } from "react";

import { COUNTRIES, COUNTRY_CODES } from "@wageslav3/ppp";
import { Button } from "@wageslav3/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@wageslav3/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@wageslav3/ui/components/input-group";
import { NativeSelect, NativeSelectOption } from "@wageslav3/ui/components/native-select";
import { Separator } from "@wageslav3/ui/components/separator";
import { TimerButton } from "~/components/timer-button";

import { useTimer } from "./-components/timer-context";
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
		isRunning,
		activeElapsedMs,
		earnings,
		moneyFormatter,
		startTimer,
		pauseTimer,
		resetTimer,
	} = useTimer();

	return (
		<div className="flex flex-1 flex-col justify-center gap-8 p-8">
			{/* Config strip */}
			<div className="flex flex-wrap items-end gap-4">
				<FieldGroup className="min-w-[12rem] flex-1">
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
								onChange={(event) => setHourlyWage(event.target.value)}
							/>
						</InputGroup>
					</Field>
				</FieldGroup>

				<FieldGroup className="min-w-[12rem] flex-1">
					<Field>
						<FieldLabel htmlFor={countryId}>Home country</FieldLabel>
						<NativeSelect
							id={countryId}
							value={homeCountryCode}
							onChange={(event) => setHomeCountryCode(event.target.value)}
						>
							{COUNTRY_CODES.map((code) => (
								<NativeSelectOption key={code} value={code}>
									{COUNTRIES[code]!.name} ({COUNTRIES[code]!.currency})
								</NativeSelectOption>
							))}
						</NativeSelect>
					</Field>
				</FieldGroup>
			</div>

			<Separator />

			{/* Timer */}
			<div className="flex flex-col items-center gap-8 py-10">
				<div className="flex flex-col items-center gap-2">
					<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
						elapsed
					</p>
					<p className="font-mono text-7xl tracking-tight tabular-nums sm:text-8xl lg:text-9xl">
						{formatDuration(activeElapsedMs)}
					</p>
				</div>

				<div className="flex flex-col items-center gap-2">
					<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
						earned
					</p>
					<p className="font-mono text-5xl tracking-tight tabular-nums sm:text-6xl lg:text-7xl">
						{moneyFormatter.format(earnings)}
					</p>
				</div>

				<div className="flex flex-wrap items-center justify-center gap-3">
					{isRunning ? (
						<TimerButton type="button" variant="secondary" onClick={pauseTimer}>
							<PauseIcon data-icon="inline-start" />
							Stop
						</TimerButton>
					) : (
						<TimerButton type="button" onClick={startTimer}>
							<PlayIcon data-icon="inline-start" />
							Start
						</TimerButton>
					)}
					<Button
						type="button"
						variant="outline"
						className="h-16 rounded-xl px-6 text-xl"
						onClick={resetTimer}
					>
						<RotateCcwIcon data-icon="inline-start" />
						Reset
					</Button>
				</div>
			</div>
		</div>
	);
}
