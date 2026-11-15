import {
	Cancel01Icon,
	Loading03Icon,
	Tick02Icon,
	Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceIcon,
	TraceLine,
	TraceTitle,
} from "@wagesav3/ui/components/trace";

export const TOOL_LABELS = {
	list_jobs: {
		active: "Reading jobs",
		done: "Read jobs",
		failed: "Couldn't read jobs",
	},
	create_job: {
		active: "Creating job",
		done: "Created job",
		failed: "Couldn't create job",
	},
	update_job: {
		active: "Updating job",
		done: "Updated job",
		failed: "Couldn't update job",
	},
	delete_job: {
		active: "Deleting job",
		done: "Deleted job",
		failed: "Couldn't delete job",
	},
	set_active_job: {
		active: "Switching active job",
		done: "Switched active job",
		failed: "Couldn't switch active job",
	},
} as const;

function toolLabel(name: string) {
	if (name in TOOL_LABELS) {
		return TOOL_LABELS[name as keyof typeof TOOL_LABELS];
	}

	return { active: name, done: name, failed: name };
}

export function ToolCallItem({
	name,
	args,
	done,
	failed,
	inFlight,
}: {
	name: string;
	args?: string;
	done: boolean;
	failed: boolean;
	inFlight: boolean;
}) {
	const label = toolLabel(name);
	const isActive = !done && !failed && inFlight;

	let status: "error" | "running" | undefined;

	if (failed) {
		status = "error";
	} else if (isActive) {
		status = "running";
	}

	let title = label.active;

	if (failed) {
		title = label.failed;
	} else if (done) {
		title = label.done;
	}

	let icon = <HugeiconsIcon icon={Wrench01Icon} />;

	if (failed) {
		icon = <HugeiconsIcon icon={Cancel01Icon} />;
	} else if (done) {
		icon = <HugeiconsIcon icon={Tick02Icon} />;
	} else if (isActive) {
		icon = <HugeiconsIcon icon={Loading03Icon} className="animate-spin" />;
	}

	const showArgs = Boolean(args?.trim()) && (done || failed);

	const line = (
		<TraceLine status={status}>
			<TraceIcon>{icon}</TraceIcon>
			<TraceTitle>{title}</TraceTitle>
		</TraceLine>
	);

	if (!showArgs) {
		return <Trace>{line}</Trace>;
	}

	return (
		<Trace>
			<TraceCollapsible>
				<TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
				<TraceCollapsibleContent>
					<pre className="overflow-x-auto font-mono text-[11px] whitespace-pre-wrap">
						{args}
					</pre>
				</TraceCollapsibleContent>
			</TraceCollapsible>
		</Trace>
	);
}
