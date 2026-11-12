import { toolDefinition } from "@tanstack/ai";
import { z } from "zod";

import { countryCodeEnum } from "@wagesav3/schemas";

const countryCodeField = countryCodeEnum.meta({
	description:
		"ISO 3166-1 alpha-2 country where this job's pay is economically based (e.g. US, DE, TH). Required on create_job. Anchors PPP feels-like comparisons.",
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

const sessionShape = z.object({
	id: z.string(),
	jobId: z.string(),
	jobName: z.string(),
	startedAt: z.number().meta({ description: "Unix ms" }),
	endedAt: z.number().meta({ description: "Unix ms" }),
	note: z.string().nullable(),
	currency: z.string(),
	hourlyRateMinor: z.number().int(),
	totalBreakMs: z.number().int(),
});

const isoDate = z
	.string()
	.meta({ description: "ISO-8601 datetime, e.g. 2026-05-20T08:57:00-07:00" });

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
		"Permanently delete a job. Fails if the job has any work sessions — delete those first or keep the job for history. Requires user approval before running.",
	inputSchema: z.object({ jobId: z.string().min(1) }),
	outputSchema: z.object({ id: z.string() }),
	needsApproval: true,
});

export const setActiveJobDef = toolDefinition({
	name: "set_active_job",
	description:
		"Set which job is active. Pass jobId=null to clear the active job.",
	inputSchema: z.object({ jobId: z.string().nullable() }),
	outputSchema: z.object({ ok: z.boolean() }),
});

// ---------- Work sessions ----------

export const listSessionsDef = toolDefinition({
	name: "list_sessions",
	description:
		"List the user's completed work sessions, newest first. Limit defaults to 20.",
	inputSchema: z.object({
		limit: z.number().int().min(1).max(100).optional(),
	}),
	outputSchema: z.object({ sessions: z.array(sessionShape) }),
});

export const createSessionDef = toolDefinition({
	name: "create_session",
	description:
		"Create a completed work session in the past. If jobId is omitted, the user's active job is used. startedAt and endedAt are ISO datetimes. Pass breaks as ISO start/end pairs that fall within the session window.",
	inputSchema: z.object({
		jobId: z.string().optional(),
		startedAt: isoDate,
		endedAt: isoDate,
		note: z.string().max(2000).optional(),
		breaks: z
			.array(z.object({ startedAt: isoDate, endedAt: isoDate }))
			.optional(),
	}),
	outputSchema: z.object({ id: z.string() }),
});

export const updateSessionDef = toolDefinition({
	name: "update_session",
	description:
		"Edit an existing work session's start/end time or note. Does not change breaks; existing breaks must still fall within the new window.",
	inputSchema: z.object({
		workSessionId: z.string().min(1),
		startedAt: isoDate,
		endedAt: isoDate,
		note: z.string().max(2000).optional().nullable(),
	}),
	outputSchema: z.object({ id: z.string() }),
});

export const deleteSessionDef = toolDefinition({
	name: "delete_session",
	description:
		"Permanently delete a work session. Requires user approval before running.",
	inputSchema: z.object({ workSessionId: z.string().min(1) }),
	outputSchema: z.object({ id: z.string() }),
	needsApproval: true,
});

export const allToolDefs = [
	// Jobs
	listJobsDef,
	createJobDef,
	updateJobDef,
	deleteJobDef,
	setActiveJobDef,
	// Work sessions
	listSessionsDef,
	createSessionDef,
	updateSessionDef,
	deleteSessionDef,
] as const;

export const mutationToolNames: ReadonlySet<string> = new Set([
	createJobDef.name,
	updateJobDef.name,
	deleteJobDef.name,
	setActiveJobDef.name,
	createSessionDef.name,
	updateSessionDef.name,
	deleteSessionDef.name,
]);
