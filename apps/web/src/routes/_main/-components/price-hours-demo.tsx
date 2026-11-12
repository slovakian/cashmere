import { useEffect, useState } from "react";

const EXAMPLES = [
	{ price: "$48", hours: "1.8 hr" },
	{ price: "$12", hours: "27 min" },
	{ price: "$299", hours: "11 hr" },
] as const;

const PRICE_MS = 900;
const HOURS_MS = 1600;
const HOLD_MS = 1800;

/**
 * Small loop: a price appears, then its life-cost in hours beside it.
 */
export function PriceHoursDemo() {
	const [index, setIndex] = useState(0);
	const [phase, setPhase] = useState<"price" | "hours" | "hold">("price");

	useEffect(() => {
		const delays =
			phase === "price" ? PRICE_MS : phase === "hours" ? HOURS_MS : HOLD_MS;

		const id = setTimeout(() => {
			if (phase === "price") {
				setPhase("hours");
			} else if (phase === "hours") {
				setPhase("hold");
			} else {
				setIndex((i) => (i + 1) % EXAMPLES.length);
				setPhase("price");
			}
		}, delays);

		return () => {
			clearTimeout(id);
		};
	}, [phase, index]);

	const example = EXAMPLES[index];
	const showHours = phase === "hours" || phase === "hold";

	return (
		<div
			aria-live="polite"
			className="text-muted-foreground font-mono text-sm tracking-tight"
		>
			<span className="text-foreground tabular-nums">{example.price}</span>
			<span
				className={`ml-3 inline-block transition-opacity duration-500 ${
					showHours ? "opacity-100" : "opacity-0"
				}`}
			>
				→ <span className="text-foreground">{example.hours}</span>
			</span>
		</div>
	);
}
