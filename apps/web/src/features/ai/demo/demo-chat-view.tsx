import { useEffect, useState } from "react";

import { Button } from "@wagesav3/ui/components/button";
import { EncryptedText } from "@wagesav3/ui/components/ui/encrypted-text";

import { ToolCallItem } from "../chat-tool-call";
import type { DemoMessage, DemoPart } from "./types";

function DemoGlitchName() {
	const [glitchKey, setGlitchKey] = useState(0);
	useEffect(() => {
		let timeoutId: ReturnType<typeof setTimeout>;

		const scheduleNext = () => {
			const delay = 6000 + Math.random() * 9000;
			timeoutId = setTimeout(() => {
				setGlitchKey((k) => k + 1);
				scheduleNext();
			}, delay);
		};

		scheduleNext();

		return () => {
			clearTimeout(timeoutId);
		};
	}, []);

	return (
		<EncryptedText
			key={glitchKey}
			text="wagesav3"
			revealDelayMs={70}
			flipDelayMs={60}
		/>
	);
}

function DemoOnlineStatus() {
	const [statusKey, setStatusKey] = useState(0);
	useEffect(() => {
		let timeoutId: ReturnType<typeof setTimeout>;

		const scheduleNext = () => {
			const delay = 7000 + Math.random() * 8000;
			timeoutId = setTimeout(() => {
				setStatusKey((k) => k + 1);
				scheduleNext();
			}, delay);
		};

		scheduleNext();

		return () => {
			clearTimeout(timeoutId);
		};
	}, []);

	return (
		<div className="text-primary flex items-center gap-2 text-[10px] tracking-widest uppercase">
			<span className="relative inline-flex size-1.5">
				<span className="bg-primary/60 absolute inline-flex size-full animate-ping rounded-full" />
				<span className="bg-primary relative inline-flex size-1.5 rounded-full" />
			</span>
			<EncryptedText
				key={statusKey}
				text="wagesav3 // online"
				revealDelayMs={55}
				flipDelayMs={50}
			/>
		</div>
	);
}

function DemoThinkingIndicator() {
	return (
		<div
			className="text-primary flex items-center gap-2 font-mono text-xs tracking-tight"
			aria-hidden
		>
			<span className="inline-block w-[1ch] text-center opacity-70">⠋</span>
			<EncryptedText text="thinking" revealDelayMs={45} flipDelayMs={40} />
		</div>
	);
}

function DemoPartView({
	part,
	isLatestAssistant,
	textRevealKey,
}: {
	part: DemoPart;
	isLatestAssistant: boolean;
	textRevealKey: string;
}) {
	if (part.type === "text") {
		if (part.encrypt === false) {
			return (
				<p className="font-mono leading-relaxed whitespace-pre-wrap">
					{part.content}
				</p>
			);
		}

		return (
			<p className="font-mono leading-relaxed whitespace-pre-wrap">
				<EncryptedText
					key={textRevealKey}
					text={part.content}
					revealDelayMs={28}
					flipDelayMs={32}
				/>
			</p>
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

	return (
		<div className={isUser ? "text-foreground" : "text-foreground/90"}>
			{showHeader ? (
				<div
					className={`${
						isUser ? "text-muted-foreground" : "text-primary"
					} mb-1 font-mono text-[10px] tracking-widest uppercase`}
				>
					{isUser ? "you" : isLatestAssistant ? <DemoGlitchName /> : "wagesav3"}
				</div>
			) : null}
			<div className="space-y-1.5">
				{message.parts.map((part) => (
					<DemoPartView
						key={
							part.type === "tool-call"
								? `${message.id}-tool-${part.id}`
								: `${message.id}-text-${part.content}`
						}
						part={part}
						isLatestAssistant={isLatestAssistant}
						textRevealKey={
							part.type === "tool-call"
								? `${message.id}-tool-${part.id}`
								: `${message.id}-text-${part.content}`
						}
					/>
				))}
			</div>
		</div>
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
		<div className="space-y-3">
			<div className="flex items-center justify-between gap-2">
				<DemoOnlineStatus />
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
			<div className="flex flex-col gap-2">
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
				{thinking ? <DemoThinkingIndicator /> : null}
			</div>
			<p className="text-muted-foreground/60 font-mono text-[10px] tracking-wide">
				Example conversation — type below to start for real
			</p>
		</div>
	);
}
