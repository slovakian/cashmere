export const AI_USAGE_LIMITS = {
	window: "daily" as const,
	dailyTokenLimit: 100_000,
	warnAtPercent: 0.8,
} as const;
