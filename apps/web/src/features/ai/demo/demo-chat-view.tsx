import { Button } from "@wagesav3/ui/components/button";
import { Bubble, BubbleContent } from "@wagesav3/ui/components/bubble";
import { Marker, MarkerContent } from "@wagesav3/ui/components/marker";
import {
	Message,
	MessageContent,
	MessageHeader,
} from "@wagesav3/ui/components/message";

import { ToolCallItem } from "../chat-tool-call";
import type { DemoMessage, DemoPart } from "./types";

function DemoPartView({
	part,
	isLatestAssistant,
	isUser,
}: {
	part: DemoPart;
	isLatestAssistant: boolean;
	isUser: boolean;
}) {
	if (part.type === "text") {
		const align = isUser ? "end" : "start";

		return (
			<Bubble align={align} variant={isUser ? "default" : "secondary"}>
				<BubbleContent
					className={
						isUser
							? "rounded-3xl rounded-br-sm whitespace-pre-wrap"
							: "rounded-3xl rounded-tl-sm whitespace-pre-wrap"
					}
				>
					{part.content}
				</BubbleContent>
			</Bubble>
		);
	}

	return (
		<ToolCallItem
			name={part.name}
			done={part.done}
			failed={false}
			inFlight={part.inFlight && isLatestAssistant}
		/>
	);
}

function DemoMessageRow({
	message,
	showHeader,
	isLatestAssistant,
}: {
	message: DemoMessage;
	showHeader: boolean;
	isLatestAssistant: boolean;
}) {
	const isUser = message.role === "user";
	const align = isUser ? "end" : "start";

	return (
		<Message align={align}>
			<MessageContent className="gap-3">
				{showHeader ? (
					<MessageHeader className="text-muted-foreground px-1 font-mono text-[10px] tracking-widest uppercase">
						{isUser ? "you" : "seneca"}
					</MessageHeader>
				) : null}
				{message.parts.map((part) => (
					<DemoPartView
						key={
							part.type === "tool-call"
								? `${message.id}-tool-${part.id}`
								: `${message.id}-text-${part.content}`
						}
						part={part}
						isLatestAssistant={isLatestAssistant}
						isUser={isUser}
					/>
				))}
			</MessageContent>
		</Message>
	);
}

interface DemoChatViewProps {
	messages: DemoMessage[];
	thinking: boolean;
	onSkip: () => void;
}

export function DemoChatView({
	messages,
	thinking,
	onSkip,
}: DemoChatViewProps) {
	let lastAssistantIdx = -1;

	for (let i = messages.length - 1; i >= 0; i--) {
		if (messages[i].role !== "user") {
			lastAssistantIdx = i;
			break;
		}
	}

	return (
		<div className="flex flex-col gap-6">
			<div className="flex items-center justify-between gap-2">
				<div className="text-muted-foreground flex items-center gap-2 font-mono text-[10px] tracking-widest uppercase">
					<span className="bg-primary relative inline-flex size-1.5 rounded-full" />
					seneca // online
				</div>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={onSkip}
					className="text-muted-foreground hover:text-foreground h-7 shrink-0 px-2 font-mono text-[10px] tracking-wide uppercase"
				>
					Skip
				</Button>
			</div>
			<div className="flex flex-col gap-6">
				{messages.map((m, i) => {
					const prev = messages[i - 1];
					const showHeader = !prev || prev.role !== m.role;

					return (
						<DemoMessageRow
							key={m.id}
							message={m}
							showHeader={showHeader}
							isLatestAssistant={i === lastAssistantIdx}
						/>
					);
				})}
				{thinking ? (
					<Marker>
						<MarkerContent className="shimmer text-muted-foreground">
							Thinking…
						</MarkerContent>
					</Marker>
				) : null}
			</div>
			<p className="text-muted-foreground/60 font-mono text-[10px] tracking-wide">
				Example conversation — type below to start for real
			</p>
		</div>
	);
}
