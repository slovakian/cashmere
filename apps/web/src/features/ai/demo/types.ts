export type OnboardingStatus = "pending" | "completed";

export type OnboardingReason = "sent" | "demo" | "skip";

export type DemoEvent =
	| { type: "wait"; ms: number }
	| { type: "user"; text: string }
	| { type: "thinking"; ms: number }
	| { type: "assistant"; text: string; encrypt?: boolean }
	| { type: "tool"; name: string; activeMs: number };

export interface DemoScenario {
	id: string;
	events: DemoEvent[];
}

export interface DemoTextPart {
	type: "text";
	content: string;
	encrypt?: boolean;
}

export interface DemoToolPart {
	type: "tool-call";
	id: string;
	name: string;
	done: boolean;
	inFlight: boolean;
}

export type DemoPart = DemoTextPart | DemoToolPart;

export interface DemoMessage {
	id: string;
	role: "user" | "assistant";
	parts: DemoPart[];
}
