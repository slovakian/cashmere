import { useEffect, useState } from "react";

const DEFAULT_SYMBOL = "✳";

// Symbols chosen for visually centered glyphs (no baseline descenders, roughly
// equal optical weight). Avoid asymmetric shapes like triangles or arrows.
const SYMBOL_POOL = [
	"✳",
	"✱",
	"✲",
	"❋",
	"✴",
	"✻",
	"✶",
	"✦",
	"❂",
	"❉",
	"✺",
	"◆",
	"●",
	"■",
	"※",
] as const;

function randomGlitchChar(exclude: string) {
	const choices = SYMBOL_POOL.filter((c) => c !== exclude);

	return choices[Math.floor(Math.random() * choices.length)] ?? DEFAULT_SYMBOL;
}

interface GlitchSymbolProps {
	className?: string;
}

export function GlitchSymbol({ className }: GlitchSymbolProps) {
	const [char, setChar] = useState<string>(DEFAULT_SYMBOL);

	useEffect(() => {
		let glitchTimeouts: ReturnType<typeof setTimeout>[] = [];
		let scheduleTimeout: ReturnType<typeof setTimeout>;

		const runGlitch = () => {
			// Burst of 4–7 rapid swaps, each 40–90ms apart, then settle.
			const burstCount = 4 + Math.floor(Math.random() * 4);
			let elapsed = 0;
			const glitchState = { last: DEFAULT_SYMBOL };

			for (let i = 0; i < burstCount; i++) {
				elapsed += 40 + Math.floor(Math.random() * 50);
				const delay = elapsed;
				glitchTimeouts.push(
					setTimeout(() => {
						glitchState.last = randomGlitchChar(glitchState.last);
						setChar(glitchState.last);
					}, delay)
				);
			}

			glitchTimeouts.push(
				setTimeout(() => {
					setChar(DEFAULT_SYMBOL);
				}, elapsed + 60)
			);
			scheduleTimeout = setTimeout(runGlitch, 3000 + Math.random() * 6000);
		};

		scheduleTimeout = setTimeout(runGlitch, 2000 + Math.random() * 4000);

		return () => {
			clearTimeout(scheduleTimeout);

			for (const t of glitchTimeouts) {
				clearTimeout(t);
			}

			glitchTimeouts = [];
		};
	}, []);

	return (
		<span className={className} suppressHydrationWarning>
			{char}
		</span>
	);
}
