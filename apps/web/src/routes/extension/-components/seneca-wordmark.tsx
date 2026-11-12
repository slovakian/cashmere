import { cn } from "@wagesav3/ui/lib/utils";
import { PRODUCT_NAME } from "~/lib/brand";

export function SenecaWordmark({ className }: { className?: string }) {
	return (
		<span
			className={cn("font-heading font-semibold tracking-tight", className)}
		>
			{PRODUCT_NAME}
		</span>
	);
}
