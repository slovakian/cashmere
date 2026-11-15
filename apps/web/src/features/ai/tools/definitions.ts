import { toolDefinition } from "@tanstack/ai";
import { z } from "zod";

import { countryCodeEnum } from "@wagesav3/schemas";

const countryCodeField = countryCodeEnum.meta({
	description:
		"ISO 3166-1 alpha-2 country where this job's pay is economically based (e.g. US, DE, TH). Required on create_job.",
});

const jobShape = z.object({
	id: z.string(),
	name: z.string(),
	wageType: z.enum(["HOURLY", "SALARY"]),
	hourlyRateMinor: z.number().int().nullable(),
	annualSalaryMinor: z.number().int().nullable(),
	annualHours: z.number().int().nullable(),
	currency: z.string(),
	// Validated against the canonical ISO list, same as the create/update inputs.
	// The DB column is TEXT, but writes always go through countryCodeEnum and we
	// wipe any incompatible data, so stored codes are guaranteed valid here.
	countryCode: countryCodeEnum.nullable(),
	isActive: z.boolean(),
	notes: z.string().nullable().meta({
		description:
			"Freeform AI-authored rationale for annualHours and related wage assumptions. Read this before revising annualHours so prior assumptions are preserved.",
	}),
});

const notesField = z.string().max(2000).optional().meta({
	description:
		"AI-authored rationale for annualHours, ~200-400 chars. Must reference the inputs and the user's lunch framing. Only writable in the same call that sets annualHours.",
});

// ---------- Jobs ----------

export const listJobsDef = toolDefinition({
	name: "list_jobs",
	description: "List all of the user's jobs. Returns the active job first.",
	inputSchema: z.object({}),
	outputSchema: z.object({ jobs: z.array(jobShape) }),
});

export const createJobDef = toolDefinition({
	name: "create_job",
	description:
		"Create a new job. countryCode (ISO 3166-1 alpha-2) is required. For HOURLY pass hourlyRateMinor (cents). For SALARY pass annualSalaryMinor (cents) and annualHours, and pair annualHours with a notes string summarizing how you arrived at it (inputs + the user's lunch framing). Set setActive=true to make it the active job; otherwise the first job is auto-activated.",
	inputSchema: z.object({
		name: z.string().min(1).max(100),
		wageType: z.enum(["HOURLY", "SALARY"]),
		currency: z.string().length(3).meta({ description: "ISO 4217 e.g. USD" }),
		countryCode: countryCodeField,
		hourlyRateMinor: z.number().int().positive().optional(),
		annualSalaryMinor: z.number().int().positive().optional(),
		annualHours: z.number().int().positive().optional(),
		setActive: z.boolean().optional(),
		notes: notesField,
	}),
	outputSchema: z.object({ job: jobShape }),
});

export const updateJobDef = toolDefinition({
	name: "update_job",
	description:
		"Update a job. Only the fields valid for the job's wageType are applied. To switch wageType, create a new job instead. notes may only be passed together with annualHours — to revise the rationale, recompute annualHours and pass both fields. Calls that pass notes without annualHours are rejected.",
	inputSchema: z.object({
		jobId: z.string().min(1),
		name: z.string().min(1).max(100).optional(),
		currency: z.string().length(3).optional(),
		countryCode: countryCodeField.optional(),
		hourlyRateMinor: z.number().int().positive().optional(),
		annualSalaryMinor: z.number().int().positive().optional(),
		annualHours: z.number().int().positive().optional(),
		notes: notesField,
	}),
	outputSchema: z.object({ job: jobShape }),
});

export const deleteJobDef = toolDefinition({
	name: "delete_job",
	description:
		"Permanently delete a job (and any leftover historical work sessions for that job). Requires user approval before running.",
	inputSchema: z.object({ jobId: z.string().min(1) }),
	outputSchema: z.object({ id: z.string() }),
	needsApproval: true,
});

export const setActiveJobDef = toolDefinition({
	name: "set_active_job",
	description:
		"Set which job is active. Pass jobId=null to clear the active job. The active job feeds the browser extension's life-time cost conversions.",
	inputSchema: z.object({ jobId: z.string().nullable() }),
	outputSchema: z.object({ ok: z.boolean() }),
});

export const suggestChoicesDef = toolDefinition({
	name: "suggest_choices",
	description:
		"Present short suggested answers for the question you just asked in chat text. Use when the user can answer with a small set of common options (hourly vs salary, lunch framing, country shortcuts, yes/no). Always write the question as normal assistant text too — this only renders choice cards. The user may pick a card or type freely in the input.",
	inputSchema: z.object({
		choices: z
			.array(
				z.object({
					label: z.string().min(1).max(80),
					value: z.string().min(1).max(200).optional().meta({
						description:
							"Message sent when the user picks this choice. Defaults to label.",
					}),
				})
			)
			.min(2)
			.max(6),
	}),
	outputSchema: z.object({ presented: z.boolean() }),
});

export const allToolDefs = [
	listJobsDef,
	createJobDef,
	updateJobDef,
	deleteJobDef,
	setActiveJobDef,
	suggestChoicesDef,
] as const;

export const mutationToolNames: ReadonlySet<string> = new Set([
	createJobDef.name,
	updateJobDef.name,
	deleteJobDef.name,
	setActiveJobDef.name,
]);
