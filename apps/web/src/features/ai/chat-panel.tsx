import { ArrowUp01Icon, StopCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { useQueryClient } from "@tanstack/react-query";
import { ClientOnly, useNavigate, useRouter } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Bubble, BubbleContent } from "@wagesav3/ui/components/bubble";
import { Button } from "@wagesav3/ui/components/button";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupTextarea,
} from "@wagesav3/ui/components/input-group";
import {
	Message,
	MessageContent,
	MessageHeader,
} from "@wagesav3/ui/components/message";
import { ScrollArea } from "@wagesav3/ui/components/scroll-area";
import { EncryptedText } from "@wagesav3/ui/components/ui/encrypted-text";
import { useHydrated } from "~/hooks/use-hydrated";

import { ToolCallItem } from "./chat-tool-call";
import { ChoiceCards, parseSuggestChoicesArgs } from "./choice-cards";
import {
	DemoChatClient,
	DemoChatFallback,
	completeChatOnboarding,
	readChatOnboarding,
} from "./demo";
import { mutationToolNames, suggestChoicesDef } from "./tools/definitions";
import { AiUsageMeter } from "./usage-meter";

interface ChatPanelProps {
	/** Optional draft / prefill from a home guided action. */
	initialMessage?: string;
	/** When true with `initialMessage`, send once on mount. */
	autoSend?: boolean;
}

export function ChatPanel({
	initialMessage,
	autoSend = false,
}: ChatPanelProps = {}) {
	const router = useRouter();
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const {
		messages,
		sendMessage,
		isLoading,
		error,
		stop,
		addToolApprovalResponse,
	} = useChat({
		connection: fetchServerSentEvents("/api/ai/chat"),
		onFinish: () => {
			void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] });
		},
		onError: () => {
			void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] });
		},
	});

	const [input, setInput] = useState(() =>
		autoSend ? "" : (initialMessage?.trim() ?? "")
	);

	const scrollAreaRef = useRef<HTMLDivElement | null>(null);
	const didAutoSendRef = useRef(false);
	const hydrated = useHydrated();

	const [onboardingStatus, setOnboardingStatus] = useState<
		"pending" | "completed"
	>(() => readChatOnboarding().status);

	useEffect(() => {
		if (!hydrated) {
			return;
		}

		setOnboardingStatus(readChatOnboarding().status);
	}, [hydrated]);

	const markOnboardingComplete = useCallback(
		(reason: "sent" | "demo" | "skip") => {
			completeChatOnboarding(reason);
			setOnboardingStatus("completed");
		},
		[]
	);

	useEffect(() => {
		const trimmed = initialMessage?.trim();

		if (!autoSend || !trimmed || didAutoSendRef.current || isLoading) {
			return;
		}

		didAutoSendRef.current = true;

		if (onboardingStatus === "pending") {
			markOnboardingComplete("sent");
		}

		void sendMessage(trimmed);
		void navigate({
			to: "/chat",
			search: {},
			replace: true,
		});
	}, [
		autoSend,
		initialMessage,
		isLoading,
		markOnboardingComplete,
		navigate,
		onboardingStatus,
		sendMessage,
	]);

	const showDemo =
		hydrated &&
		messages.length === 0 &&
		onboardingStatus === "pending" &&
		!(autoSend && initialMessage?.trim());

	const handleSkipDemo = useCallback(() => {
		markOnboardingComplete("skip");
	}, [markOnboardingComplete]);

	const mutationResultCount = useMemo(() => {
		let n = 0;

		for (const m of messages) {
			const callIdToName = new Map<string, string>();

			for (const p of m.parts) {
				if (p.type === "tool-call") {
					callIdToName.set(p.id, p.name);
				}
			}

			for (const p of m.parts) {
				if (
					p.type === "tool-result" &&
					p.state === "complete" &&
					!isErrorResult(p)
				) {
					const name = callIdToName.get(p.toolCallId);

					if (name && mutationToolNames.has(name)) {
						n++;
					}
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

	const scrollChatToBottom = useCallback(() => {
		const viewport = scrollAreaRef.current?.querySelector(
			'[data-slot="scroll-area-viewport"]'
		);

		if (viewport instanceof HTMLElement) {
			viewport.scrollTo({ top: viewport.scrollHeight });
		}
	}, []);

	useEffect(() => {
		scrollChatToBottom();
	}, [messages, scrollChatToBottom]);

	const sendUserText = useCallback(
		(text: string) => {
			const trimmed = text.trim();

			if (!trimmed || isLoading) {
				return;
			}

			if (onboardingStatus === "pending") {
				markOnboardingComplete("sent");
			}

			setInput("");
			void sendMessage(trimmed);
		},
		[isLoading, markOnboardingComplete, onboardingStatus, sendMessage]
	);

	const onSubmit = (e: FormEvent) => {
		e.preventDefault();
		sendUserText(input);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div ref={scrollAreaRef} className="min-h-0 flex-1">
				<ScrollArea className="h-full">
					<div className="flex flex-col gap-3 px-4 py-4 text-sm">
						{messages.length === 0 && showDemo ? (
							<ClientOnly fallback={<DemoChatFallback />}>
								<DemoChatClient
									onSkip={handleSkipDemo}
									onActivity={scrollChatToBottom}
								/>
							</ClientOnly>
						) : messages.length === 0 ? (
							<CompletedEmptyState
								onPick={(s) => {
									setInput(s);
								}}
							/>
						) : (
							(() => {
								let lastAssistantIdx = -1;

								for (let i = messages.length - 1; i >= 0; i--) {
									if (messages[i].role !== "user") {
										lastAssistantIdx = i;
										break;
									}
								}

								return messages.map((m, i) => (
									<MessageView
										key={m.id}
										message={m}
										isLatestAssistant={i === lastAssistantIdx}
										isLoading={isLoading}
										onApprove={(id, approved) =>
											void addToolApprovalResponse({ id, approved })
										}
										onPickChoice={sendUserText}
									/>
								));
							})()
						)}
						{isLoading && shouldShowThinking(messages) ? (
							<ThinkingIndicator />
						) : null}
						{error ? (
							<p className="text-destructive text-xs">{error.message}</p>
						) : null}
					</div>
				</ScrollArea>
			</div>
			<div className="shrink-0 px-3 pt-1 pb-3">
				<form onSubmit={onSubmit}>
					<InputGroup className="bg-muted/60">
						<InputGroupTextarea
							value={input}
							onChange={(e) => {
								setInput(e.target.value);
							}}
							onKeyDown={(e) => {
								if (e.key === "Enter" && !e.shiftKey) {
									e.preventDefault();
									onSubmit(e);
								}
							}}
							placeholder="Ask about jobs, wages, or life-cost…"
							rows={1}
							className="max-h-36 min-h-10 px-3 py-2.5 text-sm shadow-none"
						/>
						<InputGroupAddon align="inline-end">
							{isLoading ? (
								<InputGroupButton
									type="button"
									variant="default"
									size="icon-sm"
									onClick={stop}
									aria-label="Stop"
									className="bg-primary text-primary-foreground hover:bg-primary/90 size-8 rounded-full"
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
									className="bg-primary text-primary-foreground hover:bg-primary/90 size-8 rounded-full"
								>
									<HugeiconsIcon icon={ArrowUp01Icon} />
								</InputGroupButton>
							)}
						</InputGroupAddon>
					</InputGroup>
				</form>
			</div>
			<AiUsageMeter />
		</div>
	);
}

const EMPTY_PROMPTS = [
	"add my barista job at $22/hour",
	"help me figure out my real hourly rate on salary",
	"switch my active job to freelance design",
	"how many hours until I can afford a new laptop?",
	"add Home Depot at $18/hr in the US",
	"revise my annual hours — I got an extra week of PTO",
];

function CompletedEmptyState({ onPick }: { onPick: (s: string) => void }) {
	const [promptIdx, setPromptIdx] = useState(() =>
		Math.floor(Math.random() * EMPTY_PROMPTS.length)
	);

	useEffect(() => {
		const id = setInterval(() => {
			setPromptIdx((i) => {
				const next = Math.floor(Math.random() * (EMPTY_PROMPTS.length - 1));

				return next >= i ? next + 1 : next;
			});
		}, 3800);

		return () => {
			clearInterval(id);
		};
	}, []);

	const prompt = EMPTY_PROMPTS[promptIdx];

	return (
		<div className="flex flex-col gap-3 text-sm">
			<p className="text-muted-foreground leading-relaxed">
				Ask me to add a job, update your earnings, or check your life-cost wage.
			</p>
			<button
				type="button"
				onClick={() => {
					onPick(prompt);
				}}
				className="text-muted-foreground hover:text-foreground group flex w-full items-start gap-2 text-left leading-relaxed transition-colors"
				aria-label={`Try: ${prompt}`}
			>
				<span className="text-primary/70 group-hover:text-primary">&gt;</span>
				<span className="line-clamp-2 flex-1">{prompt}</span>
			</button>
		</div>
	);
}

type MessageType = ReturnType<typeof useChat>["messages"][number];

function MessageView({
	message,
	isLatestAssistant,
	isLoading,
	onApprove,
	onPickChoice,
}: {
	message: MessageType;
	isLatestAssistant: boolean;
	isLoading: boolean;
	onApprove: (id: string, approved: boolean) => void;
	onPickChoice: (value: string) => void;
}) {
	const isUser = message.role === "user";
	const align = isUser ? "end" : "start";

	const { completedToolIds, failedToolIds, suggestChoices } = useMemo(() => {
		const completed = new Set<string>();
		const failed = new Set<string>();
		let choices: ReturnType<typeof parseSuggestChoicesArgs> = null;

		for (const p of message.parts) {
			if (p.type === "tool-result") {
				if (p.state === "error" || isErrorResult(p)) {
					failed.add(p.toolCallId);
				} else if (p.state === "complete") {
					completed.add(p.toolCallId);
				}
			}

			if (
				p.type === "tool-call" &&
				p.name === suggestChoicesDef.name &&
				typeof p.arguments === "string"
			) {
				choices = parseSuggestChoicesArgs(p.arguments) ?? choices;
			}
		}

		return {
			completedToolIds: completed,
			failedToolIds: failed,
			suggestChoices: choices,
		};
	}, [message.parts]);

	const showChoices =
		!isUser && isLatestAssistant && !isLoading && suggestChoices != null;

	return (
		<Message align={align}>
			<MessageContent>
				{isUser ? null : (
					<MessageHeader className="text-primary px-1 font-mono text-[10px] tracking-widest uppercase">
						{isLatestAssistant ? <GlitchName /> : "seneca"}
					</MessageHeader>
				)}
				{message.parts.map((part, i) => {
					if (part.type === "text" && part.content) {
						return (
							<Bubble
								// eslint-disable-next-line react/no-array-index-key -- parts are append-only and stable
								key={`text-${i}`}
								align={align}
								variant={isUser ? "default" : "secondary"}
							>
								<BubbleContent
									className={
										isUser
											? "rounded-3xl rounded-br-none whitespace-pre-wrap"
											: "rounded-3xl rounded-tl-none whitespace-pre-wrap"
									}
								>
									{part.content}
								</BubbleContent>
							</Bubble>
						);
					}

					if (part.type === "tool-call") {
						if (part.name === suggestChoicesDef.name) {
							return null;
						}

						if (part.state === "approval-requested" && part.approval) {
							return (
								<ApprovalCard
									key={part.id}
									name={part.name}
									args={part.arguments}
									onApprove={() => {
										onApprove(part.approval!.id, true);
									}}
									onDeny={() => {
										onApprove(part.approval!.id, false);
									}}
								/>
							);
						}

						return (
							<ToolCallItem
								key={part.id}
								name={part.name}
								args={part.arguments}
								done={completedToolIds.has(part.id)}
								failed={failedToolIds.has(part.id)}
								inFlight={isLatestAssistant && isLoading}
							/>
						);
					}

					return null;
				})}
				{showChoices && suggestChoices ? (
					<ChoiceCards
						choices={suggestChoices}
						disabled={isLoading}
						onPick={onPickChoice}
					/>
				) : null}
			</MessageContent>
		</Message>
	);
}

function isErrorResult(part: { content?: string; error?: string }): boolean {
	if (part.error) {
		return true;
	}

	if (typeof part.content !== "string") {
		return false;
	}

	if (part.content.startsWith("Error executing tool:")) {
		return true;
	}

	try {
		const parsed: unknown = JSON.parse(part.content);

		// SAFETY: tool failures serialize as JSON `{ error: string }`; narrow before reading.
		if (
			parsed != null &&
			typeof parsed === "object" &&
			"error" in parsed &&
			// SAFETY: `error` key presence checked above.
			typeof parsed.error === "string"
		) {
			return true;
		}

		return false;
	} catch {
		return false;
	}
}

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function Spinner() {
	const [i, setI] = useState(0);
	useEffect(() => {
		const id = setInterval(() => {
			setI((v) => (v + 1) % SPINNER_FRAMES.length);
		}, 80);

		return () => {
			clearInterval(id);
		};
	}, []);

	return (
		<span className="inline-block w-[1ch] text-center tabular-nums">
			{SPINNER_FRAMES[i]}
		</span>
	);
}

function Dots() {
	const [i, setI] = useState(1);
	useEffect(() => {
		const id = setInterval(() => {
			setI((v) => (v % 3) + 1);
		}, 350);

		return () => {
			clearInterval(id);
		};
	}, []);

	return (
		<span aria-hidden className="inline-block w-[3ch] text-left tabular-nums">
			{".".repeat(i)}
		</span>
	);
}

function shouldShowThinking(messages: ReturnType<typeof useChat>["messages"]) {
	const last = messages.at(-1);

	if (!last) {
		return true;
	}

	if (last.role === "user") {
		return true;
	}

	const hasStreamedText = last.parts.some(
		(p) => p.type === "text" && p.content.length > 0
	);

	const hasToolCall = last.parts.some(
		(p) => p.type === "tool-call" && p.name !== suggestChoicesDef.name
	);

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
	"counting cents",
	"converting to life-time",
	"converting to hours",
	"pricing your time",
	"running the numbers",
	"grounding in data",
	"tool calling",
	"shipping soon",
];

function ThinkingIndicator() {
	const [verbIdx, setVerbIdx] = useState(() =>
		Math.floor(Math.random() * THINKING_VERBS.length)
	);

	useEffect(() => {
		const id = setInterval(() => {
			setVerbIdx(
				(v) =>
					(v + 1 + Math.floor(Math.random() * (THINKING_VERBS.length - 1))) %
					THINKING_VERBS.length
			);
		}, 1800);

		return () => {
			clearInterval(id);
		};
	}, []);
	const verb = THINKING_VERBS[verbIdx];

	return (
		<div
			className="text-primary flex items-center gap-2 px-1 font-mono text-xs tracking-tight"
			aria-live="polite"
			role="status"
		>
			<span className="inline-block w-[1ch] text-center">
				<Spinner />
			</span>
			<EncryptedText
				key={verbIdx}
				text={verb}
				revealDelayMs={45}
				flipDelayMs={40}
			/>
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

		return () => {
			clearTimeout(timeoutId);
		};
	}, []);

	return (
		<EncryptedText
			key={glitchKey}
			text="seneca"
			revealDelayMs={70}
			flipDelayMs={60}
		/>
	);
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
		<div className="border-border flex flex-col gap-2 rounded-xl border p-3">
			<div className="text-xs">
				Run <span className="font-semibold">{name}</span>?
			</div>
			<pre className="bg-muted overflow-x-auto rounded-lg p-2 font-mono text-[10px]">
				{args}
			</pre>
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
