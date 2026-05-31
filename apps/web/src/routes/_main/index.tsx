import {
	ArrowDown01Icon,
	Coffee02Icon,
	PauseIcon,
	PlayIcon,
	ReloadIcon,
	Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { COUNTRIES, countryForCurrency, SUPPORTED_COUNTRY_CODES } from "@wageslav3/ppp";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@wageslav3/ui/components/dropdown-menu";
import { Separator } from "@wageslav3/ui/components/separator";
import { Page } from "~/components/page";
import { TimerButton } from "~/components/timer-button";
import { useAuth } from "~/features/auth/query";
import {
	useBillableMs,
	useCountryPickerLocked,
	useEarnings,
	useEarningsCurrency,
	useHasSession,
	useHomeCountry,
	useIsOnBreak,
	useIsRunning,
	useMoneyFormatter,
	useTimerClock,
	useTimerField,
} from "~/features/timer";
import { DEFAULT_HOME_COUNTRY } from "~/features/timer/store/slices/preferences-slice";

import { JobSelector } from "./-components/job-selector";
import { TimerComparison } from "./-components/timer-comparison";

const mainRouteApi = getRouteApi("/_main");
import { WageEditor } from "./-components/wage-editor";
import { formatDuration } from "./-lib/format-duration";

export const Route = createFileRoute("/_main/")({
	component: HomeComponent,
});

function HomeComponent() {
	useTimerClock();
	const { data: session } = useAuth();
	const timerSnapshot = mainRouteApi.useLoaderData();

	const homeCountry = useHomeCountry();
	const homeCountryCode = useTimerField.homeCountryCode();
	const setHomeCountryCode = useTimerField.setHomeCountryCode();
	const countryPickerLocked = useCountryPickerLocked();
	const earningsCurrency = useEarningsCurrency();
	const lockedCurrencyCountry =
		countryForCurrency(earningsCurrency) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!;

	const isRunning = useIsRunning();
	const isOnBreak = useIsOnBreak();
	const hasSession = useHasSession();
	const billableMs = useBillableMs();
	const earnings = useEarnings();
	const moneyFormatter = useMoneyFormatter();

	const startSession = useTimerField.startSession();
	const endSession = useTimerField.endSession();
	const resetSession = useTimerField.resetSession();
	const startBreak = useTimerField.startBreak();
	const endBreak = useTimerField.endBreak();

	return (
		<Page>
			<Page.Header>
				{session ? (
					<>
						<Page.HeaderItem>
							<JobSelector />
						</Page.HeaderItem>
						<Separator orientation="vertical" />
					</>
				) : null}

				<Page.HeaderItem>
					<WageEditor />
				</Page.HeaderItem>

				<Separator orientation="vertical" />

				<Page.HeaderItem>
					{countryPickerLocked ? (
						<span className="text-muted-foreground flex items-center gap-2 font-mono text-xs tracking-[0.2em] uppercase">
							<span>Currency</span>
							<span className="text-primary">
								{lockedCurrencyCountry.name} ({lockedCurrencyCountry.currency})
							</span>
						</span>
					) : (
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
								<span className="text-primary">
									{homeCountry.name} ({homeCountry.currency})
								</span>
								<HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} className="size-3.5" />
							</DropdownMenuTrigger>
							<DropdownMenuContent align="start" className="bg-card max-h-80 w-72 overflow-y-auto">
								{SUPPORTED_COUNTRY_CODES.map((code) => {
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
					)}
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex flex-1 flex-col">
				<div className="flex flex-1 flex-col items-center justify-center gap-10 p-8">
					<div className="flex flex-col items-center gap-2">
						<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
							earned
						</p>
						<p className="font-mono text-7xl tracking-tight tabular-nums sm:text-8xl lg:text-9xl">
							{moneyFormatter.format(earnings)}
						</p>
					</div>

					<div className="flex flex-col items-center gap-2">
						<p className="text-muted-foreground/60 font-mono text-xs tracking-[0.24em] uppercase">
							{isOnBreak ? "on break" : "elapsed"}
						</p>
						<p className="text-muted-foreground font-mono text-5xl tracking-tight tabular-nums sm:text-6xl lg:text-7xl">
							{formatDuration(billableMs)}
						</p>
					</div>

					<div className="flex flex-wrap items-center justify-center gap-3">
						{!isRunning ? (
							<TimerButton type="button" onClick={() => void startSession()}>
								<HugeiconsIcon icon={PlayIcon} strokeWidth={2} />
								Start
							</TimerButton>
						) : isOnBreak ? (
							<TimerButton type="button" onClick={() => void endBreak()}>
								<HugeiconsIcon icon={PlayIcon} strokeWidth={2} />
								Resume
							</TimerButton>
						) : (
							<TimerButton type="button" variant="secondary" onClick={() => void startBreak()}>
								<HugeiconsIcon icon={Coffee02Icon} strokeWidth={2} />
								Take break
							</TimerButton>
						)}

						{isRunning ? (
							<TimerButton type="button" variant="secondary" onClick={() => void endSession()}>
								<HugeiconsIcon icon={PauseIcon} strokeWidth={2} />
								Stop
							</TimerButton>
						) : null}

						{hasSession ? (
							<TimerButton type="button" variant="outline" onClick={() => void resetSession()}>
								<HugeiconsIcon icon={ReloadIcon} strokeWidth={2} />
								Reset
							</TimerButton>
						) : null}
					</div>
				</div>

				<Separator orientation="horizontal" />

				<TimerComparison
					signedIn={timerSnapshot.signedIn}
					ssrComparisons={timerSnapshot.ssrComparisons}
					ssrHomeCountryCode={timerSnapshot.preferences?.homeCountryCode ?? null}
					ssrComparisonCodes={timerSnapshot.preferences?.comparisonCountryCodes ?? []}
				/>
			</Page.Content>
		</Page>
	);
}
