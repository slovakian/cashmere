import { useQuery } from "@tanstack/react-query";

import { getAiUsageSummary } from "~/data/ai/get-ai-usage-summary";

function formatTokenCount(n: number): string {
	if (n >= 1_000_000) {
		const m = n / 1_000_000;
		return `${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, "")}M`;
	}
	if (n >= 1000) {
		const k = n / 1000;
		return `${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}k`;
	}
	return String(n);
}

export function AiUsageMeter() {
	const { data } = useQuery({
		queryKey: ["ai-usage-summary"],
		queryFn: () => getAiUsageSummary(),
		staleTime: 30_000,
	});

	if (!data) return null;

	const usedLabel = formatTokenCount(data.used);
	const limitLabel = formatTokenCount(data.limit);

	const className =
		data.status === "exceeded"
			? "text-destructive/80"
			: data.status === "warn"
				? "text-muted-foreground"
				: "text-muted-foreground/50";

	return (
		<p className={`px-4 py-1.5 text-center font-mono text-[10px] tracking-wide ${className}`}>
			{usedLabel} / {limitLabel} today
		</p>
	);
}
