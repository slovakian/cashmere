export const OPENROUTER_DEFAULT_MODEL = "openai/gpt-4o-mini-2024-07-18" as const;
export const OPENROUTER_TRANSCRIBE_MODEL = "qwen/qwen3-asr-flash-2026-02-10" as const;
export const OPENROUTER_APP_TITLE = "WageSlav3";
export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1" as const;

/** Max recorded audio length in seconds — enforced on client (auto-stop) and server (reject). */
export const TRANSCRIBE_MAX_SECONDS = 60 as const;
/** Max upload size in bytes — server rejects above this. */
export const TRANSCRIBE_MAX_BYTES = 25 * 1024 * 1024;
