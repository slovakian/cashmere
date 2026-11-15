/** Server-only — import from `./adapter` in API routes, not from client code. */
export { createOpenRouterAdapter } from "./adapter";

export { attachAiDebugSink } from "./observability";

export {
	OPENROUTER_APP_TITLE,
	OPENROUTER_BASE_URL,
	OPENROUTER_DEFAULT_MODEL,
} from "./constants";
