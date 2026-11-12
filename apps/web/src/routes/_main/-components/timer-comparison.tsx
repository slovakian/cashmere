import {
	ArrowDown01Icon,
	Cancel01Icon,
	PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMemo } from "react";

import {
	COUNTRIES,
	createMoneyFormatter,
	flagEmoji,
	getCountry,
	SUPPORTED_COUNTRY_CODES,
} from "@wagesav3/ppp";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@wagesav3/ui/components/dropdown-menu";
import {
	MAX_COMPARISON_COUNTRIES,
	useComparisons,
	useHomeCountry,
	useMoneyFormatter,
	useTimerField,
} from "~/features/timer";
import type { Comparison } from "~/features/timer/lib/compute-comparisons";
import { DEFAULT_HOME_COUNTRY } from "~/features/timer/store/slices/preferences-slice";
import { useHydrated } from "~/hooks/use-hydrated";

import {
	TIMER_COMPARISON_SHELL_CLASS,
	TimerComparisonPlaceholder,
} from "./timer-comparison-placeholder";

function formatMultiplier(multiplier: number): string {
	return `${multiplier.toFixed(1)}×`;
}

export interface TimerComparisonProps {
	signedIn: boolean;
	ssrComparisons: Comparison[];
	ssrHomeCountryCode: string | null;
	ssrComparisonCodes: string[];
}

export function TimerComparison({
	signedIn,
	ssrComparisons,
	ssrHomeCountryCode,
	ssrComparisonCodes,
}: TimerComparisonProps) {
	const hydrated = useHydrated();
	const storeComparisons = useComparisons();
	const homeCountry = useHomeCountry();
	const comparisonCodes = useTimerField.comparisonCountryCodes();
	const addComparisonCountry = useTimerField.addComparisonCountry();
	const removeComparisonCountry = useTimerField.removeComparisonCountry();
	const clientMoneyFormatter = useMoneyFormatter();

	const useLoaderSnapshot = signedIn && !hydrated;
	const comparisons = useLoaderSnapshot ? ssrComparisons : storeComparisons;
	const activeCodes = useLoaderSnapshot ? ssrComparisonCodes : comparisonCodes;

	const ssrHomeCountry = useMemo(() => {
		if (!ssrHomeCountryCode) {
			return null;
		}

		return getCountry(ssrHomeCountryCode) ?? COUNTRIES[DEFAULT_HOME_COUNTRY];
	}, [ssrHomeCountryCode]);

	const ssrMoneyFormatter = useMemo(() => {
		if (!ssrHomeCountry) {
			return null;
		}

		return createMoneyFormatter(ssrHomeCountry);
	}, [ssrHomeCountry]);

	const moneyFormatter =
		useLoaderSnapshot && ssrMoneyFormatter
			? ssrMoneyFormatter
			: clientMoneyFormatter;

	const pickerHome =
		useLoaderSnapshot && ssrHomeCountry ? ssrHomeCountry : homeCountry;

	const atCap = activeCodes.length >= MAX_COMPARISON_COUNTRIES;

	const availableCodes = SUPPORTED_COUNTRY_CODES.filter(
		(code) => code !== pickerHome.code && !activeCodes.includes(code)
	);

	const isEmpty = comparisons.length === 0;

	const picker = (
		<DropdownMenu>
			<DropdownMenuTrigger
				disabled={atCap}
				render={
					<button
						type="button"
						className="text-muted-foreground hover:text-foreground focus-visible:text-foreground flex items-center gap-1.5 font-mono text-xs tracking-[0.2em] uppercase transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
					/>
				}
			>
				<HugeiconsIcon
					icon={PlusSignIcon}
					strokeWidth={2}
					className="size-3.5"
				/>
				<span>{isEmpty ? "Compare your earnings abroad" : "Compare"}</span>
				{isEmpty ? null : (
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						strokeWidth={2}
						className="size-3.5"
					/>
				)}
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="bg-card max-h-80 w-72 overflow-y-auto"
			>
				{availableCodes.map((code) => {
					const country = COUNTRIES[code];

					return (
						<DropdownMenuItem
							key={code}
							onClick={() => {
								addComparisonCountry(code);
							}}
							className="font-mono text-xs"
						>
							<span className="mr-2">{flagEmoji(code)}</span>
							<span className="flex-1">
								{country.name} ({country.currency})
							</span>
						</DropdownMenuItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);

	if (!hydrated && !signedIn) {
		return <TimerComparisonPlaceholder />;
	}

	if (isEmpty) {
		return (
			<section
				className={`${TIMER_COMPARISON_SHELL_CLASS} items-center justify-center`}
			>
				{picker}
			</section>
		);
	}

	return (
		<section className={`${TIMER_COMPARISON_SHELL_CLASS} gap-3`}>
			<div className="flex items-center justify-between gap-3">
				<p className="text-muted-foreground/60 font-mono text-xs tracking-[0.24em] uppercase">
					feels like abroad
				</p>
				{atCap ? (
					<span className="text-muted-foreground/40 font-mono text-[0.625rem] tracking-[0.2em] uppercase">
						max {MAX_COMPARISON_COUNTRIES}
					</span>
				) : (
					picker
				)}
			</div>

			<ul
				className="flex max-h-40 flex-col gap-2.5 overflow-y-auto pb-4"
				style={{
					maskImage:
						"linear-gradient(to bottom, black calc(100% - 1.5rem), transparent)",
					WebkitMaskImage:
						"linear-gradient(to bottom, black calc(100% - 1.5rem), transparent)",
				}}
			>
				{comparisons.map(({ code, country, flag, result }) => (
					<li
						key={code}
						className="flex items-center gap-2 font-mono text-sm tabular-nums"
					>
						<span className="shrink-0">{flag}</span>
						<span className="text-muted-foreground min-w-0 flex-1 truncate tracking-[0.12em] uppercase">
							{country.name}
						</span>
						<span
							className="text-foreground shrink-0 whitespace-nowrap"
							suppressHydrationWarning={useLoaderSnapshot}
						>
							feels like{" "}
							{moneyFormatter.format(result.equivalentInHomeCurrency)}
						</span>
						<span className="text-primary shrink-0">
							{formatMultiplier(result.multiplier)}
						</span>
						{hydrated ? (
							<button
								type="button"
								aria-label={`Remove ${country.name}`}
								onClick={() => {
									removeComparisonCountry(code);
								}}
								className="text-muted-foreground/60 hover:text-foreground focus-visible:text-foreground shrink-0 transition-colors focus-visible:outline-none"
							>
								<HugeiconsIcon
									icon={Cancel01Icon}
									strokeWidth={2}
									className="size-3.5"
								/>
							</button>
						) : (
							<span className="size-3.5 shrink-0" aria-hidden />
						)}
					</li>
				))}
			</ul>
		</section>
	);
}
