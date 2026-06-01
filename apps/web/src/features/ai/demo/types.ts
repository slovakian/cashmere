export type OnboardingStatus = "pending" | "completed";

export type OnboardingReason = "sent" | "demo" | "skip";

export type DemoEvent =
	| { type: "wait"; ms: number }
	| { type: "user"; text: string }
	| { type: "thinking"; ms: number }
	| { type: "assistant"; text: string; encrypt?: boolean }
	| { type: "tool"; name: string; activeMs: number };

export type DemoScenario = {
	id: string;
	events: DemoEvent[];
};

export type DemoTextPart = {
	type: "text";
	content: string;
	encrypt?: boolean;
};

export type DemoToolPart = {
	type: "tool-call";
	id: string;
	name: string;
	done: boolean;
	inFlight: boolean;
};

export type DemoPart = DemoTextPart | DemoToolPart;

export type DemoMessage = {
	id: string;
	role: "user" | "assistant";
	parts: DemoPart[];
};
