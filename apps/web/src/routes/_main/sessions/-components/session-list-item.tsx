import { useMemo, useState } from "react";

import { Button } from "@wageslav3/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@wageslav3/ui/components/dropdown-menu";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import type { WorkSessionRow } from "~/data/work-session/get-work-sessions";
import { formatDurationMs } from "~/lib/format-duration";
import { formatSessionDate, formatSessionTime } from "~/lib/format-session-datetime";

import { DeleteSessionDialog } from "./delete-session-dialog";
import { EditSessionDialog } from "./edit-session-dialog";

const MS_PER_HOUR = 3_600_000;

function sumBreakMs(breaks: WorkSessionRow["breaks"]): number {
	return breaks.reduce((acc, b) => acc + (b.endedAt - b.startedAt), 0);
}

function formatEarnings(billableMs: number, hourlyRateMinor: number, currency: string): string {
	const earningsMinor = Math.round((billableMs / MS_PER_HOUR) * hourlyRateMinor);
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
	jobs: ReadonlyArray<TimerSnapshotJob>;
}) {
	const [editOpen, setEditOpen] = useState(false);
	const [deleteOpen, setDeleteOpen] = useState(false);

	const startedAt = useMemo(() => new Date(session.startedAt), [session.startedAt]);
	const endedAt = useMemo(() => new Date(session.endedAt), [session.endedAt]);

	const totalMs = session.endedAt - session.startedAt;
	const breakMs = sumBreakMs(session.breaks);
	const billableMs = Math.max(0, totalMs - breakMs);

	return (
		<li className="grid grid-cols-[1fr_auto] items-start gap-4 px-4 py-3">
			<div className="flex min-w-0 flex-col gap-1">
				<div className="flex items-baseline gap-3">
					<span className="text-foreground font-mono text-sm">{formatSessionDate(startedAt)}</span>
					<span className="text-muted-foreground font-mono text-xs tabular-nums">
						{formatSessionTime(startedAt)} → {formatSessionTime(endedAt)}
					</span>
				</div>
				<div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs">
					<span>{session.jobName}</span>
					<span className="text-muted-foreground/70">·</span>
					<span className="tabular-nums">{formatDurationMs(billableMs)}</span>
					{breakMs > 0 ? (
						<>
							<span className="text-muted-foreground/70">·</span>
							<span className="tabular-nums">break {formatDurationMs(breakMs)}</span>
						</>
					) : null}
					<span className="text-muted-foreground/70">·</span>
					<span className="text-foreground tabular-nums">
						{formatEarnings(billableMs, session.hourlyRateMinorSnapshot, session.currencySnapshot)}
					</span>
				</div>
				{session.note ? (
					<p className="text-muted-foreground/90 max-w-prose truncate text-xs">{session.note}</p>
				) : null}
			</div>

			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							variant="ghost"
							size="sm"
							className="font-mono text-xs"
							aria-label="Session actions"
						>
							…
						</Button>
					}
				/>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onClick={() => setEditOpen(true)}>Edit</DropdownMenuItem>
					<DropdownMenuItem
						onClick={() => setDeleteOpen(true)}
						className="text-destructive focus:text-destructive"
					>
						Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<EditSessionDialog session={session} jobs={jobs} open={editOpen} onOpenChange={setEditOpen} />
			<DeleteSessionDialog sessionId={session.id} open={deleteOpen} onOpenChange={setDeleteOpen} />
		</li>
	);
}
