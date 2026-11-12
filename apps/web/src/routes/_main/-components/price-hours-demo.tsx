/**
 * Quiet static example of price → life-cost (no animation).
 */
export function PriceHoursExample() {
	return (
		<p className="text-foreground text-sm leading-relaxed">
			<span className="font-medium tabular-nums">$48</span>
			<span className="text-muted-foreground"> → </span>
			<span className="font-medium tabular-nums">1.8 hours</span>
			<span className="text-muted-foreground"> of life at $27 an hour.</span>
		</p>
	);
}
