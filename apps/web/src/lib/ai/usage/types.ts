export interface TokenUsageTotals {
	promptTokens: number;
	completionTokens: number;
	totalTokens: number;
}

export interface RecordAiUsageInput {
	userId: string;
	requestId: string;
	model: string | null;
	finishReason: string | null;
	usage: TokenUsageTotals;
}
