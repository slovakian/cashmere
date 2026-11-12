import { useMemo, useState } from "react";

import { Button } from "@wagesav3/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@wagesav3/ui/components/dropdown-menu";
import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
} from "@wagesav3/ui/components/item";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import type { WorkSessionRow } from "~/data/work-session/get-work-sessions";
import { formatDurationMs } from "~/lib/format-duration";
import {
	formatSessionDate,
	formatSessionTime,
} from "~/lib/format-session-datetime";

import { DeleteSessionDialog } from "./delete-session-dialog";
import { EditSessionDialog } from "./edit-session-dialog";

const MS_PER_HOUR = 3_600_000;

function sumBreakMs(breaks: WorkSessionRow["breaks"]): number {
	return breaks.reduce((acc, b) => acc + (b.endedAt - b.startedAt), 0);
}

function formatEarnings(
	billableMs: number,
	hourlyRateMinor: number,
	currency: string
): string {
	const earningsMinor = Math.round(
		(billableMs / MS_PER_HOUR) * hourlyRateMinor
	);

	return new Intl.NumberFormat(undefined, {
		style: "currency",
		currency,
		minimumFractionDigits: 2,
	}).format(earningsMinor / 100);
}

export function SessionListItem({
	session,
	jobs,
}: {
	session: WorkSessionRow;
	jobs: readonly TimerSnapshotJob[];
}) {
	const [editOpen, setEditOpen] = useState(false);
	const [deleteOpen, setDeleteOpen] = useState(false);

	const startedAt = useMemo(
		() => new Date(session.startedAt),
		[session.startedAt]
	);

	const endedAt = useMemo(() => new Date(session.endedAt), [session.endedAt]);

	const totalMs = session.endedAt - session.startedAt;
	const breakMs = sumBreakMs(session.breaks);
	const billableMs = Math.max(0, totalMs - breakMs);

	return (
		<>
			<Item
				render={<li />}
				variant="default"
				size="default"
				className="flex-nowrap rounded-none border-0 bg-transparent px-4 py-3 shadow-none"
			>
				<ItemContent className="min-w-0 flex-1 shrink flex-col gap-1">
					<div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 font-mono">
						<span
							className="text-foreground text-sm leading-snug"
							suppressHydrationWarning
						>
							{formatSessionDate(startedAt)}
						</span>
						<span
							className="text-muted-foreground text-xs leading-snug tabular-nums"
							suppressHydrationWarning
						>
							{formatSessionTime(startedAt)} → {formatSessionTime(endedAt)}
						</span>
					</div>
					<ItemDescription className="line-clamp-2 font-mono text-xs [&>a:hover]:text-inherit">
						<span>{session.jobName}</span>
						<span className="text-muted-foreground/70"> · </span>
						<span className="tabular-nums">{formatDurationMs(billableMs)}</span>
						{breakMs > 0 ? (
							<>
								<span className="text-muted-foreground/70"> · </span>
								<span className="tabular-nums">
									break {formatDurationMs(breakMs)}
								</span>
							</>
						) : null}
					</ItemDescription>
					{session.note ? (
						<ItemDescription className="text-muted-foreground/90 max-w-prose truncate font-mono text-xs [&>a:hover]:text-inherit">
							{session.note}
						</ItemDescription>
					) : null}
				</ItemContent>
				<ItemContent className="flex-none shrink-0 justify-center self-center px-3 text-end">
					<span
						className="text-chart-2 font-mono text-lg leading-snug font-semibold tracking-tight tabular-nums"
						suppressHydrationWarning
					>
						{formatEarnings(
							billableMs,
							session.hourlyRateMinorSnapshot,
							session.currencySnapshot
						)}
					</span>
				</ItemContent>
				<ItemActions className="shrink-0 self-center [&_[data-slot=button]]:font-mono">
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<Button
									variant="ghost"
									size="sm"
									className="text-xs"
									aria-label="Session actions"
								>
									…
								</Button>
							}
						/>
						<DropdownMenuContent align="end">
							<DropdownMenuItem
								onClick={() => {
									setEditOpen(true);
								}}
							>
								Edit
							</DropdownMenuItem>
							<DropdownMenuItem
								onClick={() => {
									setDeleteOpen(true);
								}}
								className="text-destructive focus:text-destructive"
							>
								Delete
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</ItemActions>
			</Item>
			<EditSessionDialog
				session={session}
				jobs={jobs}
				open={editOpen}
				onOpenChange={setEditOpen}
			/>
			<DeleteSessionDialog
				sessionId={session.id}
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
			/>
		</>
	);
}
