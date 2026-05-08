import { Button } from "@wageslav3/ui/components/button";
import { cn } from "@wageslav3/ui/lib/utils";

export function TimerButton({ className, ...props }: React.ComponentProps<typeof Button>) {
	return (
		<Button
			className={cn(
				"h-16 gap-2 rounded-xl px-6 text-xl font-semibold [&_svg:not([class*='size-'])]:size-5",
				className,
			)}
			{...props}
		/>
	);
}
