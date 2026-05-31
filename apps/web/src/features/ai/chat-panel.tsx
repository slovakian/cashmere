import { ArrowUp01Icon, Mic01Icon, StopCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@wageslav3/ui/components/button";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupTextarea,
} from "@wageslav3/ui/components/input-group";
import { Item, ItemContent, ItemMedia, ItemTitle } from "@wageslav3/ui/components/item";
import { ScrollArea } from "@wageslav3/ui/components/scroll-area";
import { EncryptedText } from "@wageslav3/ui/components/ui/encrypted-text";

import { mutationToolNames } from "./tools/definitions";
import { AiUsageMeter } from "./usage-meter";
import { TranscribeLimitError, VoiceInputRow, transcribeAudio, useVoiceRecorder } from "./voice";

export function ChatPanel() {
	const router = useRouter();
	const queryClient = useQueryClient();
	const { messages, sendMessage, isLoading, error, stop, addToolApprovalResponse } = useChat({
		connection: fetchServerSentEvents("/api/ai/chat"),
		onFinish: () => {
			void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] });
		},
		onError: () => {
			void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] });
		},
	});
	const [input, setInput] = useState("");
	const scrollAreaRef = useRef<HTMLDivElement | null>(null);

	const handleTranscribed = useCallback((text: string) => {
		const trimmed = text.trim();
		if (!trimmed) {
			toast.info("No speech detected.");
			return;
		}
		setInput((prev) => {
			if (!prev) return trimmed;
			const sep = /\s$/.test(prev) ? "" : " ";
			return `${prev}${sep}${trimmed}`;
		});
	}, []);

	const transcribeWithLimitMap = useCallback(
		async (blob: Blob, signal: AbortSignal) => {
			try {
				return await transcribeAudio(blob, signal);
			} catch (err) {
				if (err instanceof TranscribeLimitError) {
					void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] });
				}
				throw err;
			}
		},
		[queryClient],
	);

	const recorder = useVoiceRecorder({
		onTranscribed: handleTranscribed,
		transcribe: transcribeWithLimitMap,
	});

	useEffect(() => {
		if (recorder.state !== "error" || !recorder.error) return;
		const e = recorder.error;
		if (e.kind === "permission") toast.error("Microphone access denied.");
		else if (e.kind === "no-device") toast.error("No microphone found.");
		else if (e.kind === "limit") toast.error(e.message || "Daily AI usage limit reached.");
		else if (e.kind === "network") toast.error("Couldn't transcribe — try again.");
		else toast.error(e.message || "Microphone error.");
		recorder.reset();
	}, [recorder]);

	const mutationResultCount = useMemo(() => {
		let n = 0;
		for (const m of messages) {
			const callIdToName = new Map<string, string>();
			for (const p of m.parts) {
				if (p.type === "tool-call") callIdToName.set(p.id, p.name);
			}
			for (const p of m.parts) {
				if (p.type === "tool-result" && p.state === "complete" && !isErrorResult(p)) {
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
							<EmptyState onPick={(s) => setInput(s)} />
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
											isLoading={isLoading}
											onApprove={(id, approved) => void addToolApprovalResponse({ id, approved })}
										/>
									);
								});
							})()
						)}
						{isLoading && shouldShowThinking(messages) ? <ThinkingIndicator /> : null}
						{error ? <p className="text-destructive font-mono text-xs">{error.message}</p> : null}
					</div>
				</ScrollArea>
			</div>
			<div className="border-border shrink-0 border-t">
				{recorder.state === "recording" ||
				recorder.state === "stopping" ||
				recorder.state === "uploading" ||
				recorder.state === "requesting" ? (
					<VoiceInputRow
						state={recorder.state}
						stream={recorder.stream}
						elapsedMs={recorder.elapsedMs}
						maxSeconds={recorder.maxSeconds}
						onStop={recorder.stop}
						onCancel={recorder.cancel}
					/>
				) : (
					<form onSubmit={onSubmit}>
						<InputGroup
							className={
								"rounded-none border-0 !bg-transparent shadow-none dark:!bg-transparent " +
								"has-[[data-slot=input-group-control]:focus-visible]:border-0 " +
								"has-[[data-slot=input-group-control]:focus-visible]:ring-0 " +
								"has-[[data-slot=input-group-control]:focus-visible]:!bg-transparent " +
								"dark:has-[[data-slot=input-group-control]:focus-visible]:!bg-transparent"
							}
						>
							<InputGroupTextarea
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
								className={
									"px-3 py-3 font-mono text-xs shadow-none ring-0 focus-visible:ring-0 " +
									"!bg-transparent focus:!bg-transparent focus-visible:!bg-transparent dark:!bg-transparent"
								}
							/>
							<InputGroupAddon align="block-end" className="justify-end gap-1.5 px-2 pb-2">
								<InputGroupButton
									type="button"
									variant="ghost"
									size="icon-sm"
									onClick={() => void recorder.start()}
									disabled={isLoading}
									aria-label="Record voice message"
									className="text-muted-foreground hover:text-foreground size-7 rounded-full"
								>
									<HugeiconsIcon icon={Mic01Icon} />
								</InputGroupButton>
								{isLoading ? (
									<InputGroupButton
										type="button"
										variant="default"
										size="icon-sm"
										onClick={stop}
										aria-label="Stop"
										className="bg-primary text-primary-foreground hover:bg-primary/90 size-7 rounded-full"
									>
										<HugeiconsIcon icon={StopCircleIcon} />
									</InputGroupButton>
								) : (
									<InputGroupButton
										type="submit"
										variant="default"
										size="icon-sm"
										disabled={!input.trim()}
										aria-label="Send"
										className="bg-primary text-primary-foreground hover:bg-primary/90 size-7 rounded-full"
									>
										<HugeiconsIcon icon={ArrowUp01Icon} />
									</InputGroupButton>
								)}
							</InputGroupAddon>
						</InputGroup>
					</form>
				)}
			</div>
			<AiUsageMeter />
		</div>
	);
}

const EMPTY_PROMPTS = [
	"clock me in for 7:30 AM today",
	"log a 6 hour shift today with a 30 min lunch",
	"add my barista job at $22/hour",
	"what did I earn this week?",
	"switch my active job to freelance design",
	"change yesterday's session to end at 5pm",
	"show me every shift from last weekend",
	"how many hours until I can afford a new laptop?",
];

function EmptyState({ onPick }: { onPick: (s: string) => void }) {
	const [statusKey, setStatusKey] = useState(0);
	const [promptIdx, setPromptIdx] = useState(() =>
		Math.floor(Math.random() * EMPTY_PROMPTS.length),
	);

	useEffect(() => {
		const id = setInterval(() => {
			setPromptIdx((i) => {
				const next = Math.floor(Math.random() * (EMPTY_PROMPTS.length - 1));
				return next >= i ? next + 1 : next;
			});
		}, 3800);
		return () => clearInterval(id);
	}, []);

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
		return () => clearTimeout(timeoutId);
	}, []);

	const prompt = EMPTY_PROMPTS[promptIdx]!;

	return (
		<div className="space-y-3 font-mono text-xs">
			<div className="text-primary flex items-center gap-2 text-[10px] tracking-widest uppercase">
				<span className="relative inline-flex size-1.5">
					<span className="bg-primary/60 absolute inline-flex size-full animate-ping rounded-full" />
					<span className="bg-primary relative inline-flex size-1.5 rounded-full" />
				</span>
				<EncryptedText
					key={statusKey}
					text="wageslav3 // online"
					revealDelayMs={55}
					flipDelayMs={50}
				/>
			</div>
			<button
				type="button"
				onClick={() => onPick(prompt)}
				className="text-muted-foreground hover:text-foreground group flex min-h-[calc(2*1lh)] w-full items-start gap-2 text-left leading-relaxed transition-colors"
				aria-label={`Try: ${prompt}`}
			>
				<span className="text-primary/70 group-hover:text-primary animate-pulse">&gt;</span>
				<EncryptedText
					key={promptIdx}
					text={prompt}
					revealDelayMs={28}
					flipDelayMs={32}
					className="line-clamp-2 flex-1"
				/>
			</button>
			<p className="text-muted-foreground/60 pl-4 text-[10px] tracking-wide">
				tap a suggestion, or type your own
			</p>
		</div>
	);
}

type MessageType = ReturnType<typeof useChat>["messages"][number];

function MessageView({
	message,
	showHeader,
	isLatestAssistant,
	isLoading,
	onApprove,
}: {
	message: MessageType;
	showHeader: boolean;
	isLatestAssistant: boolean;
	isLoading: boolean;
	onApprove: (id: string, approved: boolean) => void;
}) {
	const isUser = message.role === "user";
	const { completedToolIds, failedToolIds } = useMemo(() => {
		const completed = new Set<string>();
		const failed = new Set<string>();
		for (const p of message.parts) {
			if (p.type !== "tool-result") continue;
			if (p.state === "error" || isErrorResult(p)) {
				failed.add(p.toolCallId);
			} else if (p.state === "complete") {
				completed.add(p.toolCallId);
			}
		}
		return { completedToolIds: completed, failedToolIds: failed };
	}, [message.parts]);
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
							// eslint-disable-next-line react/no-array-index-key -- parts are append-only and stable
							<p key={`text-${i}`} className="font-mono leading-relaxed whitespace-pre-wrap">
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
							<ToolCallItem
								key={part.id}
								name={part.name}
								done={completedToolIds.has(part.id)}
								failed={failedToolIds.has(part.id)}
								inFlight={isLatestAssistant && isLoading}
							/>
						);
					}
					return null;
				})}
			</div>
		</div>
	);
}

const TOOL_LABELS: Record<string, { active: string; done: string; failed: string }> = {
	list_jobs: { active: "Reading jobs", done: "Read jobs", failed: "Couldn't read jobs" },
	create_job: { active: "Creating job", done: "Created job", failed: "Couldn't create job" },
	update_job: { active: "Updating job", done: "Updated job", failed: "Couldn't update job" },
	delete_job: { active: "Deleting job", done: "Deleted job", failed: "Couldn't delete job" },
	set_active_job: {
		active: "Switching active job",
		done: "Switched active job",
		failed: "Couldn't switch active job",
	},
	list_sessions: {
		active: "Reading sessions",
		done: "Read sessions",
		failed: "Couldn't read sessions",
	},
	create_session: {
		active: "Logging session",
		done: "Logged session",
		failed: "Couldn't log session",
	},
	update_session: {
		active: "Editing session",
		done: "Edited session",
		failed: "Couldn't edit session",
	},
	delete_session: {
		active: "Deleting session",
		done: "Deleted session",
		failed: "Couldn't delete session",
	},
};

function isErrorResult(part: { content?: string; error?: string }): boolean {
	if (part.error) return true;
	if (typeof part.content !== "string") return false;
	// Legacy path: ToolCallManager.executeTools wraps thrown errors in this prefix.
	if (part.content.startsWith("Error executing tool:")) return true;
	// Current path: executeServerTool serializes errors as JSON { error: string }, then
	// stream/processor.js forces state="complete" regardless, so the only signal is the payload shape.
	try {
		const parsed = JSON.parse(part.content);
		return (
			parsed != null &&
			typeof parsed === "object" &&
			typeof (parsed as { error?: unknown }).error === "string"
		);
	} catch {
		return false;
	}
}

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function Spinner() {
	const [i, setI] = useState(0);
	useEffect(() => {
		const id = setInterval(() => setI((v) => (v + 1) % SPINNER_FRAMES.length), 80);
		return () => clearInterval(id);
	}, []);
	return <span className="inline-block w-[1ch] text-center tabular-nums">{SPINNER_FRAMES[i]}</span>;
}

function Dots() {
	const [i, setI] = useState(1);
	useEffect(() => {
		const id = setInterval(() => setI((v) => (v % 3) + 1), 350);
		return () => clearInterval(id);
	}, []);
	return (
		<span aria-hidden className="inline-block w-[3ch] text-left tabular-nums">
			{".".repeat(i)}
		</span>
	);
}

function ToolCallItem({
	name,
	done,
	failed,
	inFlight,
}: {
	name: string;
	done: boolean;
	failed: boolean;
	inFlight: boolean;
}) {
	const label = TOOL_LABELS[name] ?? { active: name, done: name, failed: name };
	// Tool-results can be lost (e.g. an approved tool whose result arrives in a continuation
	// stream — @tanstack/ai-client clears its toolCallId→messageId map on resetStreamState,
	// so handleToolCallResultEvent silently drops the result). Don't keep spinning forever:
	// once the run is no longer live, render an orphaned tool-call statically.
	const isActive = !done && !failed && inFlight;
	const containerClass = failed
		? "border-destructive/30 bg-destructive/[0.06] text-destructive/90"
		: done
			? "border-primary/15 bg-primary/[0.04] text-primary/60"
			: isActive
				? "border-primary/15 bg-primary/[0.04] text-primary/80"
				: "border-primary/15 bg-primary/[0.04] text-primary/50";
	return (
		<Item size="xs" className={`${containerClass} rounded-md border py-1 font-mono`}>
			<ItemMedia variant="icon" className={failed ? "text-destructive/80" : "text-primary/70"}>
				{failed ? (
					<span className="inline-block w-[1ch] text-center text-[11px]">✕</span>
				) : done ? (
					<span className="inline-block w-[1ch] text-center text-[11px]">✓</span>
				) : isActive ? (
					<Spinner />
				) : (
					<span className="inline-block w-[1ch] text-center text-[11px]">·</span>
				)}
			</ItemMedia>
			<ItemContent>
				<ItemTitle className="text-[11px] font-normal tracking-tight">
					{failed ? (
						label.failed
					) : done ? (
						label.done
					) : isActive ? (
						<>
							{label.active}
							<Dots />
						</>
					) : (
						label.active
					)}
				</ItemTitle>
			</ItemContent>
		</Item>
	);
}

function shouldShowThinking(messages: ReturnType<typeof useChat>["messages"]) {
	const last = messages[messages.length - 1];
	if (!last) return true;
	if (last.role === "user") return true;
	const hasStreamedText = last.parts.some((p) => p.type === "text" && p.content.length > 0);
	const hasToolCall = last.parts.some((p) => p.type === "tool-call");
	return !hasStreamedText && !hasToolCall;
}

const THINKING_VERBS = [
	"thinking",
	"reasoning",
	"computing",
	"parsing intent",
	"consulting context",
	"crunching",
	"deliberating",
	"synthesizing",
	"analyzing",
	"processing",
	"evaluating",
	"inferring",
	"cross-referencing",
	"pattern matching",
	"assembling response",
	"connecting dots",
	"weighing options",
	"loading context",
	"running inference",
	"decoding request",
	"indexing knowledge",
	"fetching data",
	"correlating facts",
	"drafting reply",
	"refining output",
	"double-checking",
	"sanity checking",
	"triangulating",
	"modeling scenario",
	"extrapolating",
	"distilling",
	"formulating",
	"contemplating",
	"pondering",
	"deducing",
	"hypothesizing",
	"verifying",
	"reconciling",
	"prioritizing",
	"invoking tools",
	"compiling thoughts",
	"staging response",
	"orchestrating",
	"calibrating output",
	"mapping intent",
	"negotiating with tokens",
	"herding bits",
	"buffering brilliance",
	"marshaling data",
	"synchronizing",
	"awaiting inspiration",
	"spinning up neurons",
	"warming caches",
	"deserializing intent",
	"allocating attention",
	"pollinating ideas",
	"filtering noise",
	"converging on answer",
	"iterating",
	"memoizing wisdom",
	"linting logic",
	"type-checking thoughts",
	"optimizing path",
	"attention focusing",
	"embedding meaning",
	"tokenizing nuance",
	"streaming consciousness",
	"parallel thinking",
	"checkpointing",
	"counting cents",
	"clocking hours",
	"tallying earnings",
	"converting to life-time",
	"adjusting for PPP",
	"estimating shift value",
	"mining job data",
	"scanning sessions",
	"pricing your time",
	"running the numbers",
	"punching the clock",
	"tracking the meter",
	"valuing minutes",
	"summing the shift",
	"querying payroll",
	"auditing sessions",
	"normalizing wages",
	"scaling by PPP",
	"time-costing",
	"monetizing moments",
	"indexing shifts",
	"reconciling breaks",
	"amortizing purchases",
	"hourly-izing",
	"billing mentally",
	"invoicing reality",
	"weighing tradeoffs",
	"settling accounts",
	"balancing the ledger",
	"compound interest-ing",
	"forecasting earnings",
	"projecting runway",
	"checking the math",
	"showing work",
	"carrying the one",
	"rounding carefully",
	"Fermi estimating",
	"back-of-napkin-ing",
	"rule of thumb-ing",
	"heuristic applying",
	"Occam razor-ing",
	"semantic parsing",
	"pragmatic inferring",
	"tone matching",
	"wordsmithing",
	"prose polishing",
	"fact checking",
	"grounding in data",
	"inventing nothing",
	"hallucinating not",
	"tool calling",
	"schema validating",
	"payload constructing",
	"response parsing",
	"retry backoff-ing",
	"cache warming",
	"prefetching",
	"lazy loading",
	"just-in-time compiling",
	"pipeline filling",
	"latency minimizing",
	"handshake completing",
	"DNS resolving",
	"edge computing",
	"cold starting",
	"load balancing",
	"rate limiting",
	"debouncing",
	"batching requests",
	"gathering results",
	"graph walking",
	"pathfinding",
	"scheduling fairly",
	"deadline meeting",
	"continuous improving",
	"shipping soon",
	"scope creeping not",
	"self documenting",
	"clean coding",
	"KISS keeping",
	"YAGNI respecting",
];

function ThinkingIndicator() {
	const [verbIdx, setVerbIdx] = useState(() => Math.floor(Math.random() * THINKING_VERBS.length));
	useEffect(() => {
		const id = setInterval(() => {
			setVerbIdx(
				(v) =>
					(v + 1 + Math.floor(Math.random() * (THINKING_VERBS.length - 1))) % THINKING_VERBS.length,
			);
		}, 1800);
		return () => clearInterval(id);
	}, []);
	const verb = THINKING_VERBS[verbIdx]!;
	return (
		<div
			className="text-primary flex items-center gap-2 font-mono text-xs tracking-tight"
			aria-live="polite"
			role="status"
		>
			<span className="inline-block w-[1ch] text-center">
				<Spinner />
			</span>
			<EncryptedText key={verbIdx} text={verb} revealDelayMs={45} flipDelayMs={40} />
			<Dots />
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
