import { cn } from "@wageslav3/ui/lib/utils";

export function WageSlav3Wordmark({ className }: { className?: string }) {
	return (
		<span className={cn("font-mono font-bold tracking-tight", className)}>
			<span className="text-foreground">WageSlav</span>
			<span className="text-primary">3</span>
		</span>
	);
}
