import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { useRouter } from "@tanstack/react-router";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@wageslav3/ui/components/button";
import { ScrollArea } from "@wageslav3/ui/components/scroll-area";
import { Textarea } from "@wageslav3/ui/components/textarea";
import { EncryptedText } from "@wageslav3/ui/components/ui/encrypted-text";

import { mutationToolNames } from "./tools/definitions";

export function ChatPanel() {
	const router = useRouter();
	const { messages, sendMessage, isLoading, error, stop, addToolApprovalResponse } = useChat({
		connection: fetchServerSentEvents("/api/ai/chat"),
	});
	const [input, setInput] = useState("");
	const scrollAreaRef = useRef<HTMLDivElement | null>(null);

	const mutationResultCount = useMemo(() => {
		let n = 0;
		for (const m of messages) {
			const callIdToName = new Map<string, string>();
			for (const p of m.parts) {
				if (p.type === "tool-call") callIdToName.set(p.id, p.name);
			}
			for (const p of m.parts) {
				if (p.type === "tool-result" && p.state === "complete") {
					const name = callIdToName.get(p.toolCallId);
					if (name && mutationToolNames.has(name)) n++;
				}
			}
		}
		return n;
	}, [messages]);

	useEffect(() => {
		if (mutationResultCount > 0) {
			void router.invalidate();
		}
	}, [mutationResultCount, router]);

	useEffect(() => {
		const viewport = scrollAreaRef.current?.querySelector('[data-slot="scroll-area-viewport"]');
		if (viewport instanceof HTMLElement) {
			viewport.scrollTo({ top: viewport.scrollHeight });
		}
	}, [messages]);

	const onSubmit = (e: FormEvent) => {
		e.preventDefault();
		const trimmed = input.trim();
		if (!trimmed || isLoading) return;
		setInput("");
		void sendMessage(trimmed);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div ref={scrollAreaRef} className="min-h-0 flex-1">
				<ScrollArea className="h-full">
					<div className="flex flex-col gap-2 px-4 py-3 font-mono text-sm">
						{messages.length === 0 ? (
							<EmptyState />
						) : (
							(() => {
								let lastAssistantIdx = -1;
								for (let i = messages.length - 1; i >= 0; i--) {
									if (messages[i]!.role !== "user") {
										lastAssistantIdx = i;
										break;
									}
								}
								return messages.map((m, i) => {
									const prev = messages[i - 1];
									const showHeader = !prev || prev.role !== m.role;
									return (
										<MessageView
											key={m.id}
											message={m}
											showHeader={showHeader}
											isLatestAssistant={i === lastAssistantIdx}
											onApprove={(id, approved) => void addToolApprovalResponse({ id, approved })}
										/>
									);
								});
							})()
						)}
						{error ? <p className="text-destructive font-mono text-xs">{error.message}</p> : null}
					</div>
				</ScrollArea>
			</div>
			<form onSubmit={onSubmit} className="border-border flex shrink-0 flex-col gap-2 border-t p-3">
				<Textarea
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey) {
							e.preventDefault();
							onSubmit(e as unknown as FormEvent);
						}
					}}
					placeholder="Ask me to log a shift, add a job..."
					rows={2}
					className="resize-none font-mono text-xs"
				/>
				<div className="flex items-center justify-between">
					<span className="text-muted-foreground font-mono text-[10px] tracking-widest uppercase">
						{isLoading ? "thinking…" : "enter to send"}
					</span>
					{isLoading ? (
						<Button type="button" variant="outline" size="sm" onClick={stop}>
							Stop
						</Button>
					) : (
						<Button type="submit" size="sm" disabled={!input.trim()}>
							Send
						</Button>
					)}
				</div>
			</form>
		</div>
	);
}

function EmptyState() {
	return (
		<div className="text-muted-foreground space-y-2 font-mono text-xs">
			<p>Ask me anything about your jobs and sessions.</p>
			<ul className="list-disc space-y-1 pl-4">
				<li>"Log a 6 hour shift today with a 30 min lunch."</li>
				<li>"Add a job called Home Depot, $18/hr."</li>
				<li>"Change yesterday's session to end at 5pm."</li>
			</ul>
		</div>
	);
}

type MessageType = ReturnType<typeof useChat>["messages"][number];

function MessageView({
	message,
	showHeader,
	isLatestAssistant,
	onApprove,
}: {
	message: MessageType;
	showHeader: boolean;
	isLatestAssistant: boolean;
	onApprove: (id: string, approved: boolean) => void;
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
					{isUser ? "you" : isLatestAssistant ? <GlitchName /> : "wageslav3"}
				</div>
			) : null}
			<div className="space-y-1.5">
				{message.parts.map((part, i) => {
					if (part.type === "text") {
						return (
							<p key={i} className="font-mono leading-relaxed whitespace-pre-wrap">
								{part.content}
							</p>
						);
					}
					if (part.type === "tool-call") {
						if (part.state === "approval-requested" && part.approval) {
							return (
								<ApprovalCard
									key={part.id}
									name={part.name}
									args={part.arguments}
									onApprove={() => onApprove(part.approval!.id, true)}
									onDeny={() => onApprove(part.approval!.id, false)}
								/>
							);
						}
						return (
							<div
								key={part.id}
								className="border-border text-muted-foreground rounded border border-dashed px-2 py-1 font-mono text-[11px]"
							>
								{part.name}
								{part.state === "input-streaming" ? "…" : ""}
							</div>
						);
					}
					return null;
				})}
			</div>
		</div>
	);
}

function GlitchName() {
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
		return () => clearTimeout(timeoutId);
	}, []);

	return <EncryptedText key={glitchKey} text="wageslav3" revealDelayMs={70} flipDelayMs={60} />;
}

function ApprovalCard({
	name,
	args,
	onApprove,
	onDeny,
}: {
	name: string;
	args: string;
	onApprove: () => void;
	onDeny: () => void;
}) {
	return (
		<div className="border-border space-y-2 rounded border p-2">
			<div className="font-mono text-xs">
				Run <span className="font-bold">{name}</span>?
			</div>
			<pre className="bg-muted overflow-x-auto rounded p-2 font-mono text-[10px]">{args}</pre>
			<div className="flex gap-2">
				<Button size="sm" onClick={onApprove}>
					Approve
				</Button>
				<Button size="sm" variant="outline" onClick={onDeny}>
					Deny
				</Button>
			</div>
		</div>
	);
}
