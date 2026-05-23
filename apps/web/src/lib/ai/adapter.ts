import { createOpenRouterText } from "@tanstack/ai-openrouter";

import { env } from "@wageslav3/env/server";

import { OPENROUTER_APP_TITLE, OPENROUTER_DEFAULT_MODEL } from "./constants";

export function createOpenRouterAdapter(model = OPENROUTER_DEFAULT_MODEL) {
	return createOpenRouterText(model, env.OPENROUTER_API_KEY, {
		httpReferer: env.BETTER_AUTH_URL,
		appTitle: OPENROUTER_APP_TITLE,
	});
}
