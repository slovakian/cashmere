import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@wagesav3/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@wagesav3/ui/components/dialog";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import { createManualWorkSession } from "~/data/work-session/create-manual-work-session";

import { SessionForm } from "./session-form";

export function CreateSessionDialog({
	jobs,
}: {
	jobs: readonly TimerSnapshotJob[];
}) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const hasJobs = jobs.length > 0;

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button className="font-mono" disabled={!hasJobs}>
						Add session
					</Button>
				}
			/>
			<DialogContent className="max-w-xl">
				<DialogHeader>
					<DialogTitle className="font-mono text-sm tracking-[0.2em] uppercase">
						New session
					</DialogTitle>
					<DialogDescription>Log a shift you already worked.</DialogDescription>
				</DialogHeader>
				{hasJobs ? (
					<SessionForm
						mode="create"
						jobs={jobs}
						submitLabel="Create session"
						onCancel={() => {
							setOpen(false);
						}}
						onSubmit={async (parsed) => {
							await createManualWorkSession({
								data: {
									jobId: parsed.jobId,
									startedAt: parsed.startedAt,
									endedAt: parsed.endedAt,
									note: parsed.note,
									breaks: parsed.breaks.map((b) => ({
										startedAt: b.startedAt,
										endedAt: b.endedAt,
									})),
								},
							});
							toast.success("Session created");
							setOpen(false);
							await router.invalidate();
						}}
					/>
				) : (
					<p className="text-muted-foreground text-sm">
						Create a job first — sessions need to be attached to a job.
					</p>
				)}
			</DialogContent>
		</Dialog>
	);
}
