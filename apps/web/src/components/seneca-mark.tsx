import { cn } from "@wagesav3/ui/lib/utils";

/** Shared favicon mark; `view-transition-name` morphs home ↔ chat. */
export function SenecaMark({
	className,
	size = 32,
}: {
	className?: string;
	size?: number;
}) {
	return (
		<img
			src="/favicon32.png"
			alt=""
			width={size}
			height={size}
			className={cn("size-8", className)}
			style={{ viewTransitionName: "seneca-logo" }}
		/>
	);
}
