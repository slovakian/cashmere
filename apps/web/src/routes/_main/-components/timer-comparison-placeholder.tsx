import { GlitchSymbol } from "./glitch-symbol";

/** Matches the filled comparison block so anonymous SSR does not shift layout. */
export const TIMER_COMPARISON_SHELL_CLASS =
	"flex w-full min-h-[11.5rem] flex-col px-6 py-5 sm:px-8";

export function TimerComparisonPlaceholder() {
	return (
		<section
			className={`${TIMER_COMPARISON_SHELL_CLASS} items-center justify-center gap-3`}
			aria-busy="true"
			aria-label="Loading comparison countries"
		>
			<p className="text-muted-foreground/60 font-mono text-xs tracking-[0.24em] uppercase">
				feels like abroad
			</p>
			<div className="text-primary font-mono text-2xl leading-none">
				<GlitchSymbol />
			</div>
			<p className="text-muted-foreground/40 font-mono text-[0.625rem] tracking-[0.2em] uppercase">
				calibrating
			</p>
		</section>
	);
}
