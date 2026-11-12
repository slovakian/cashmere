import { env } from "@wagesav3/env/server";

/**
 * True for local Alchemy dev stages (not prod or PR preview deploys).
 * When true, daily usage limits are tracked and shown in the UI but not enforced
 * on `/api/ai/chat` or `/api/ai/transcribe`.
 */
export function isLocalAiDev(): boolean {
	const stage = env.APP_STAGE;

	return stage !== "prod" && !stage.startsWith("pr-");
}

/** Whether the server should reject requests that exceed the daily budget. */
export function shouldEnforceAiUsageLimits(): boolean {
	return !isLocalAiDev();
}
