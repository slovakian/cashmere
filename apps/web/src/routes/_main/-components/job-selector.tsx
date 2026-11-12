import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@wagesav3/ui/components/dropdown-menu";
import { setActiveJob } from "~/data/job/set-active-job";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import { notifyExtension } from "~/features/extension-bridge/notify";
import { useTimerField } from "~/features/timer";
import { findSelectedJob } from "~/features/timer/store/slices/job-slice";
import { formatJobWage } from "~/lib/format-job-wage";

const NONE_VALUE = "__none__";

export interface JobSelectorProps {
	jobs: TimerSnapshotJob[];
	selectedJobId: string | null;
}

export function JobSelector({ jobs, selectedJobId }: JobSelectorProps) {
	const setSelectedJobId = useTimerField.setSelectedJobId();
	const selectedJob = findSelectedJob(jobs, selectedJobId);

	if (jobs.length === 0) {
		return (
			<Link
				to="/jobs"
				className="text-muted-foreground hover:text-foreground font-mono text-xs tracking-[0.2em] uppercase transition-colors"
			>
				Add a job
			</Link>
		);
	}

	const displayLabel = selectedJob ? selectedJob.name : "None";

	async function handleSelect(value: string) {
		const jobId = value === NONE_VALUE ? null : value;
		setSelectedJobId(jobId);

		try {
			await setActiveJob({ data: { jobId } });
			notifyExtension("jobChange");
		} catch {
			// Selection still applies locally; server sync can retry later.
		}
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<button
						type="button"
						className="text-muted-foreground hover:text-foreground focus-visible:text-foreground flex items-center gap-2 font-mono text-xs tracking-[0.2em] uppercase transition-colors focus-visible:outline-none"
					/>
				}
			>
				<span>Job</span>
				<span className="text-primary max-w-40 truncate">{displayLabel}</span>
				<HugeiconsIcon
					icon={ArrowDown01Icon}
					strokeWidth={2}
					className="size-3.5"
				/>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="bg-card w-72">
				<DropdownMenuItem
					onClick={async () => {
						await handleSelect(NONE_VALUE);
					}}
					className="font-mono text-xs"
				>
					<span className="flex-1">None — manual wage</span>
					{selectedJobId === null ? (
						<HugeiconsIcon
							icon={Tick02Icon}
							strokeWidth={2}
							className="size-3.5"
						/>
					) : null}
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				{jobs.map((job) => {
					const isSelected = job.id === selectedJobId;

					return (
						<DropdownMenuItem
							key={job.id}
							onClick={async () => {
								await handleSelect(job.id);
							}}
							className="font-mono text-xs"
						>
							<span className="flex-1 truncate">
								{job.name}
								<span className="text-muted-foreground ml-2">
									{formatJobWage(job)}
								</span>
							</span>
							{isSelected ? (
								<HugeiconsIcon
									icon={Tick02Icon}
									strokeWidth={2}
									className="size-3.5"
								/>
							) : null}
						</DropdownMenuItem>
					);
				})}
				<DropdownMenuSeparator />
				<DropdownMenuItem
					render={
						<Link
							to="/jobs"
							className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase"
						/>
					}
				>
					Manage jobs
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
