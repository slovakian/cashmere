import { useState } from "react";

import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@wagesav3/ui/components/drawer";
import { Input } from "@wagesav3/ui/components/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@wagesav3/ui/components/popover";
import { useIsMobile } from "@wagesav3/ui/hooks/use-mobile";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import { useTimerField } from "~/features/timer";
import type { CurrencyCountry } from "~/lib/currency-meta";
import { formatJobWage } from "~/lib/format-job-wage";

export interface WageEditorProps {
	usesManualWage: boolean;
	selectedJob: TimerSnapshotJob | null;
	hourlyWage: string;
	homeCountry: CurrencyCountry;
}

export function WageEditor({
	usesManualWage,
	selectedJob,
	hourlyWage,
	homeCountry,
}: WageEditorProps) {
	const isMobile = useIsMobile();
	const [open, setOpen] = useState(false);
	const setHourlyWage = useTimerField.setHourlyWage();

	if (!usesManualWage && selectedJob) {
		return (
			<span className="text-muted-foreground flex items-center gap-2 font-mono text-xs tracking-[0.2em] uppercase">
				<span>Wage</span>
				<span className="text-primary">{formatJobWage(selectedJob)}</span>
			</span>
		);
	}

	const trigger = (
		<button
			type="button"
			className="text-muted-foreground hover:text-foreground focus-visible:text-foreground flex items-center gap-2 font-mono text-xs tracking-[0.2em] uppercase transition-colors focus-visible:outline-none"
		>
			<span>Wage</span>
			<span className="text-primary">{homeCountry.currency}</span>
			<span className="text-primary tabular-nums">{hourlyWage || "—"}</span>
		</button>
	);

	const input = (
		<Input
			// oxlint-disable-next-line jsx-a11y/no-autofocus -- focus field when wage editor opens
			autoFocus
			inputMode="decimal"
			min="0"
			name="hourly-wage"
			placeholder="25"
			type="number"
			value={hourlyWage}
			onChange={(event) => {
				setHourlyWage(event.target.value);
			}}
			className="font-mono tabular-nums"
		/>
	);

	if (isMobile) {
		return (
			<Drawer open={open} onOpenChange={setOpen}>
				<DrawerTrigger asChild>{trigger}</DrawerTrigger>
				<DrawerContent>
					<DrawerHeader>
						<DrawerTitle>Hourly wage</DrawerTitle>
						<DrawerDescription>
							Your wage in {homeCountry.currency} per hour.
						</DrawerDescription>
					</DrawerHeader>
					<div className="px-4 pb-6">{input}</div>
				</DrawerContent>
			</Drawer>
		);
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger render={trigger} />
			<PopoverContent align="start" className="w-64">
				<div className="flex flex-col gap-2">
					<p className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase">
						Hourly wage ({homeCountry.currency})
					</p>
					{input}
				</div>
			</PopoverContent>
		</Popover>
	);
}
