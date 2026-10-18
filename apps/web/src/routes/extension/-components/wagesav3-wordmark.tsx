import { cn } from "@wagesav3/ui/lib/utils";

export function WageSav3Wordmark({ className }: { className?: string }) {
	return (
		<span className={cn("font-mono font-bold tracking-tight", className)}>
			<span className="text-foreground">WageSav</span>
			<span className="text-primary">3</span>
		</span>
	);
}
