import type { DemoScenario } from "./types";

/** Scripted onboarding conversations — not sent to the model. */
export const DEMO_SCENARIOS: DemoScenario[] = [
	{
		id: "clock-in",
		events: [
			{ type: "wait", ms: 500 },
			{ type: "user", text: "clock me in for 7:30 AM today" },
			{ type: "wait", ms: 700 },
			{ type: "thinking", ms: 1100 },
			{
				type: "assistant",
				text: "Got it — I'll start a session from 7:30 AM today.",
				encrypt: true,
			},
			{ type: "wait", ms: 450 },
			{ type: "tool", name: "create_session", activeMs: 1500 },
			{
				type: "assistant",
				text: "You're clocked in. I'll keep tracking until you clock out.",
				encrypt: true,
			},
			{ type: "wait", ms: 2800 },
		],
	},
	{
		id: "log-shift",
		events: [
			{ type: "wait", ms: 500 },
			{ type: "user", text: "log a 6 hour shift today with a 30 min lunch" },
			{ type: "wait", ms: 700 },
			{ type: "thinking", ms: 1000 },
			{
				type: "assistant",
				text: "Six hours on the clock, 30 minutes for lunch — I'll log that session.",
				encrypt: true,
			},
			{ type: "wait", ms: 400 },
			{ type: "tool", name: "create_session", activeMs: 1400 },
			{
				type: "assistant",
				text: "Done — session saved. Want me to adjust the times?",
				encrypt: true,
			},
			{ type: "wait", ms: 2800 },
		],
	},
	{
		id: "add-job",
		events: [
			{ type: "wait", ms: 500 },
			{ type: "user", text: "add my barista job at $22/hour" },
			{ type: "wait", ms: 700 },
			{ type: "thinking", ms: 1200 },
			{
				type: "assistant",
				text: "Barista at $22/hr — I'll add that as an hourly job.",
				encrypt: true,
			},
			{ type: "wait", ms: 400 },
			{ type: "tool", name: "create_job", activeMs: 1500 },
			{
				type: "assistant",
				text: "Job saved. Say the word when you want to switch active jobs or log a shift.",
				encrypt: true,
			},
			{ type: "wait", ms: 2800 },
		],
	},
];
