import { minutesToAfford } from "../wage";
import { convert } from "./fx-table";
import type { FxRateMap } from "./fx-table";
import type { PriceMatch } from "./price-detector";
import type { BadgeContent } from "./renderer";
import { formatBadge, formatBadgeAria } from "./time-format";
import type { DisplayFormat } from "./time-format";

export interface BadgeWageContext {
	/** The user's wage currency (resolved from settings/snapshot). */
	wageCurrency: string;
	/** The user's resolved hourly rate, treated as opaque (net vs gross decided upstream, §6.15). */
	hourlyRate: number;
	/** Bundled FX table merged with user overrides. */
	fxTable: FxRateMap;
	/** Badge display format. Default "hoursMinutes". */
	displayFormat?: DisplayFormat;
	/** Skip prices below this amount (in wage currency) to reduce clutter (§7). */
	minThreshold?: number;
	/** Convert foreign currencies. Default true (§6.13). */
	convertForeign?: boolean;
}

/**
 * Turn a detected price into badge content: convert to the wage currency, apply the
 * threshold, compute work-time, and format. Returns null when the price should not be
 * annotated (no rate, foreign-with-conversion-off, or below the threshold). Pure.
 */
export function computeBadgeContent(
	match: PriceMatch,
	context: BadgeWageContext
): BadgeContent | null {
	const converted = convert(
		match.amount,
		match.currencyCode,
		context.wageCurrency,
		context.fxTable,
		{
			convertForeign: context.convertForeign,
		}
	);

	if (converted == null) {
		return null;
	}

	if (context.minThreshold != null && converted < context.minThreshold) {
		return null;
	}

	const minutes = minutesToAfford(converted, context.hourlyRate);

	return {
		text: formatBadge(minutes, context.displayFormat),
		ariaLabel: formatBadgeAria(minutes),
	};
}
