import type { DemoScenario } from "./types";

/** Scripted onboarding conversations — not sent to the model. */
export const DEMO_SCENARIOS: DemoScenario[] = [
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
				text: "Job saved. Set it active so the extension can price things in work time.",
				encrypt: true,
			},
			{ type: "wait", ms: 2800 },
		],
	},
	{
		id: "switch-job",
		events: [
			{ type: "wait", ms: 500 },
			{ type: "user", text: "switch my active job to freelance design" },
			{ type: "wait", ms: 700 },
			{ type: "thinking", ms: 1000 },
			{
				type: "assistant",
				text: "I'll look up your jobs and set freelance design as active.",
				encrypt: true,
			},
			{ type: "wait", ms: 400 },
			{ type: "tool", name: "list_jobs", activeMs: 900 },
			{ type: "wait", ms: 350 },
			{ type: "tool", name: "set_active_job", activeMs: 1100 },
			{
				type: "assistant",
				text: "Done — freelance design is active for the extension.",
				encrypt: true,
			},
			{ type: "wait", ms: 2800 },
		],
	},
	{
		id: "salary-hours",
		events: [
			{ type: "wait", ms: 500 },
			{
				type: "user",
				text: "help me figure out my real hourly rate on salary",
			},
			{ type: "wait", ms: 700 },
			{ type: "thinking", ms: 1100 },
			{
				type: "assistant",
				text: "Sure — what's the job name and annual salary?",
				encrypt: true,
			},
			{ type: "wait", ms: 2800 },
		],
	},
];
