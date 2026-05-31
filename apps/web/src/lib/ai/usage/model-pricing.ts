/**
 * Relative cost multipliers per OpenRouter model, vs. the baseline chat model.
 * The daily AI usage budget (`AI_USAGE_LIMITS.dailyTokenLimit`) is denominated in
 * *weighted* tokens — when usage is recorded, raw tokens are multiplied by the
 * model's weight before being added to the daily total.
 *
 * Recalibrate by checking openrouter.ai/<model>; weight ≈ (model_$/Mtok) /
 * (baseline_$/Mtok). Round UP when uncertain — the cost of being conservative
 * is a noisier "limit reached" toast.
 *
 * When you change OPENROUTER_DEFAULT_MODEL or OPENROUTER_TRANSCRIBE_MODEL,
 * update this map. Missing models fall back to DEFAULT_WEIGHT.
 */
export const MODEL_WEIGHTS: Readonly<Record<string, number>> = {
  "mistralai/mistral-nemo": 1.0,
  "deepseek/deepseek-v4-flash": 1.0,
  "qwen/qwen3-asr-flash-2026-02-10": 2.0,
} as const;

export const DEFAULT_WEIGHT = 2.0;

export function weightFor(model: string | null | undefined): number {
  if (!model) return DEFAULT_WEIGHT;
  return MODEL_WEIGHTS[model] ?? DEFAULT_WEIGHT;
}
