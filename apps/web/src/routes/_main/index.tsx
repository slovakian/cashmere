import {
	ArrowDown01Icon,
	PauseIcon,
	PlayIcon,
	ReloadIcon,
	Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createFileRoute } from "@tanstack/react-router";
import { useId } from "react";

import { COUNTRIES, COUNTRY_CODES } from "@wageslav3/ppp";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@wageslav3/ui/components/dropdown-menu";
import { Separator } from "@wageslav3/ui/components/separator";
import { TimerButton } from "~/components/timer-button";

import { Page } from "~/components/page";
import { useTimer } from "./-components/timer-context";
import { formatDuration } from "./-lib/format-duration";

export const Route = createFileRoute("/_main/")({
	component: HomeComponent,
});

function HomeComponent() {
	const wageId = useId();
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
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<label
						htmlFor={wageId}
						className="text-muted-foreground flex items-center gap-2 font-mono text-xs tracking-[0.2em] uppercase"
					>
						<span>Wage</span>
						<span className="text-foreground/70">{homeCountry.currency}</span>
						<input
							id={wageId}
							inputMode="decimal"
							min="0"
							name="hourly-wage"
							placeholder="25"
							type="number"
							value={hourlyWage}
							onChange={(event) => setHourlyWage(event.target.value)}
							className="text-foreground placeholder:text-muted-foreground/50 focus-visible:text-foreground w-16 bg-transparent font-mono text-sm tracking-tight tabular-nums outline-none"
						/>
					</label>
				</Page.HeaderItem>

				<Separator orientation="vertical" />

				<Page.HeaderItem>
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<button
									type="button"
									className="text-muted-foreground hover:text-foreground focus-visible:text-foreground flex items-center gap-2 font-mono text-xs tracking-[0.2em] uppercase transition-colors focus-visible:outline-none"
								/>
							}
						>
							<span>Country</span>
							<span className="text-foreground/80">
								{homeCountry.name} ({homeCountry.currency})
							</span>
							<HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} className="size-3.5" />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" className="bg-card max-h-80 w-72 overflow-y-auto">
							{COUNTRY_CODES.map((code) => {
								const country = COUNTRIES[code]!;
								const isSelected = code === homeCountryCode;
								return (
									<DropdownMenuItem
										key={code}
										onClick={() => setHomeCountryCode(code)}
										className="font-mono text-xs"
									>
										<span className="flex-1">
											{country.name} ({country.currency})
										</span>
										{isSelected ? (
											<HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-3.5" />
										) : null}
									</DropdownMenuItem>
								);
							})}
						</DropdownMenuContent>
					</DropdownMenu>
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex flex-1 flex-col items-center justify-center gap-10 p-8">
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
							<HugeiconsIcon icon={PauseIcon} strokeWidth={2} />
							Stop
						</TimerButton>
					) : (
						<TimerButton type="button" onClick={startTimer}>
							<HugeiconsIcon icon={PlayIcon} strokeWidth={2} />
							Start
						</TimerButton>
					)}
					<TimerButton type="button" variant="outline" onClick={resetTimer}>
						<HugeiconsIcon icon={ReloadIcon} strokeWidth={2} />
						Reset
					</TimerButton>
				</div>
			</Page.Content>
		</Page>
	);
}
