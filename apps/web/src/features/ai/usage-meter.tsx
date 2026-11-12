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
		queryFn: async () => await getAiUsageSummary(),
		staleTime: 30_000,
	});

	if (!data || data.status === "ok") {
		return null;
	}

	const usedLabel = formatTokenCount(data.used);
	const limitLabel = formatTokenCount(data.limit);

	if (data.status === "exceeded") {
		return (
			<p
				className="text-destructive/75 px-4 py-1.5 text-center font-mono text-[10px] tracking-wide"
				role="status"
			>
				daily limit reached · resets midnight utc
			</p>
		);
	}

	return (
		<p
			className="px-4 py-1.5 text-center font-mono text-[10px] tracking-wide text-amber-600/70 dark:text-amber-500/55"
			role="status"
		>
			approaching daily limit · {usedLabel} / {limitLabel}
		</p>
	);
}
