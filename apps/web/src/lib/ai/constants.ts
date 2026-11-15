/**
 * Cheap paid DeepSeek Flash via OpenRouter.
 * Queried from https://openrouter.ai/api/v1/models — `deepseek/deepseek-v4-flash`
 * (~$0.09 / $0.18 per Mtok) is the cheapest paid Flash ID also present in
 * `@tanstack/ai-openrouter`'s typed model list. Newer `deepseek/deepseek-v4.1-flash`
 * is cheaper on the live catalog but not yet typed by the adapter.
 */
export const OPENROUTER_DEFAULT_MODEL = "deepseek/deepseek-v4-flash" as const;

export const OPENROUTER_APP_TITLE = "Seneca";
export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1" as const;
