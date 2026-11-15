import { useState } from "react";

import {
	BrainIcon,
	Loading03Icon,
	Tick02Icon,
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

/**
 * shadcn Trace-based reasoning line for TanStack AI `thinking` parts.
 * Opens while streaming; closes when finished unless the user toggled.
 */
export function ReasoningLine({
	content,
	running,
}: {
	content: string;
	running: boolean;
}) {
	const [open, setOpen] = useState<boolean | undefined>(undefined);
	const hasText = content.trim().length > 0;

	let icon = <HugeiconsIcon icon={BrainIcon} />;

	if (running) {
		icon = <HugeiconsIcon icon={Loading03Icon} className="animate-spin" />;
	} else if (hasText) {
		icon = <HugeiconsIcon icon={Tick02Icon} />;
	}

	const line = (
		<TraceLine status={running ? "running" : undefined}>
			<TraceIcon>{icon}</TraceIcon>
			<TraceTitle>{running ? "Thinking" : "Thought"}</TraceTitle>
		</TraceLine>
	);

	if (!hasText) {
		return <Trace>{line}</Trace>;
	}

	return (
		<Trace>
			<TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
				<TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
				<TraceCollapsibleContent className="whitespace-pre-wrap">
					{content}
				</TraceCollapsibleContent>
			</TraceCollapsible>
		</Trace>
	);
}
