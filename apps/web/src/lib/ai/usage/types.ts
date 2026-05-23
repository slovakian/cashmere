export type TokenUsageTotals = {
	promptTokens: number;
	completionTokens: number;
	totalTokens: number;
};

export type RecordAiUsageInput = {
	userId: string;
	requestId: string;
	model: string | null;
	finishReason: string | null;
	usage: TokenUsageTotals;
};
