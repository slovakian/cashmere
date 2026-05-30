import { env } from "@wageslav3/env/server";

/** True for local Alchemy dev stages (not prod or PR preview deploys). */
export function isLocalAiDev(): boolean {
	const stage = env.APP_STAGE;
	return stage !== "prod" && !stage.startsWith("pr-");
}
