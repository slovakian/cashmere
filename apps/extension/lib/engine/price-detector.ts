import {
	allSymbolsLongestFirst,
	currencyDecimals,
	getCurrency,
} from "./currency-registry";
import { resolveCurrency } from "./currency-resolver";
import type { CurrencyResolveContext } from "./currency-resolver";
import { parseAmount } from "./number-parser";

export interface PriceMatch {
	/** Offset of the first character of the match in the source text. */
	start: number;
	/** Offset just past the last character of the match. */
	end: number;
	/** Parsed numeric value in `currencyCode`'s major unit. */
	amount: number;
	/** Resolved ISO 4217 code. Kept on the match for multi-currency display later. */
	currencyCode: string;
	/** The exact matched substring (`"$12.99"`). */
	raw: string;
}

function escapeRegExp(value: string): string {
	return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

const DIGIT = "[0-9\\u0660-\\u0669\\u06F0-\\u06F9\\uFF10-\\uFF19]";
const GROUP_SPACE = "[\\u00A0\\u202F\\u2009\\u2007 ]";
const NUMBER = `${DIGIT}+(?:(?:[.,]|${GROUP_SPACE})${DIGIT}+)*`;

/** All-letter, two-or-more characters → must be word-bounded (codes, "kr", "Rs"). */
function isAlphaMarker(marker: string): boolean {
	return /^\p{L}+$/u.test(marker) && marker.length >= 2;
}

/** A marker that contains a non-letter glyph ($, €, CA$, S/) → no boundary needed. */
function isSymbolMarker(marker: string): boolean {
	return !/^\p{L}+$/u.test(marker);
}

// Single bare letters (L, P, R, K, D, G…) are valid currency symbols but far too noisy
// to match without a word boundary, so they are dropped — those currencies still match
// via their ISO code. (§6.3 trade-off, documented.)
const ALL_MARKERS = allSymbolsLongestFirst();
const ALPHA_ALT = ALL_MARKERS.filter(isAlphaMarker).map(escapeRegExp).join("|");

const SYMBOL_ALT = ALL_MARKERS.filter(isSymbolMarker)
	.map(escapeRegExp)
	.join("|");

interface RawMatch {
	start: number;
	end: number;
	marker: string;
	num: string;
}

interface DetectorPattern {
	re: RegExp;
	markerGroup: number;
	numGroup: number;
}

const PATTERNS: DetectorPattern[] = [
	// symbol prefix: $12, US$12, A$5
	{
		re: new RegExp(`(${SYMBOL_ALT})${GROUP_SPACE}*(${NUMBER})`, "gu"),
		markerGroup: 1,
		numGroup: 2,
	},
	// symbol suffix: 12€, 12 €
	{
		re: new RegExp(`(${NUMBER})${GROUP_SPACE}*(${SYMBOL_ALT})`, "gu"),
		markerGroup: 2,
		numGroup: 1,
	},
	// code prefix: USD 12, CHF 12
	{
		re: new RegExp(
			`(?<![\\p{L}0-9])(${ALPHA_ALT})${GROUP_SPACE}*(${NUMBER})`,
			"gu"
		),
		markerGroup: 1,
		numGroup: 2,
	},
	// code suffix: 12 USD, 100 kr
	{
		re: new RegExp(
			`(${NUMBER})${GROUP_SPACE}*(${ALPHA_ALT})(?![\\p{L}])`,
			"gu"
		),
		markerGroup: 2,
		numGroup: 1,
	},
];

function scan(text: string): RawMatch[] {
	const raw: RawMatch[] = [];

	for (const { re, markerGroup, numGroup } of PATTERNS) {
		re.lastIndex = 0;
		let m: RegExpExecArray | null;

		while ((m = re.exec(text)) !== null) {
			raw.push({
				start: m.index,
				end: m.index + m[0].length,
				marker: m[markerGroup],
				num: m[numGroup],
			});
		}
	}

	return raw;
}

/** Drop overlapping raw matches, preferring the earliest start and the longest span. */
function dedupeOverlaps(matches: RawMatch[]): RawMatch[] {
	const sorted = [...matches].sort(
		(a, b) => a.start - b.start || b.end - a.end
	);

	const kept: RawMatch[] = [];
	let cursor = -1;

	for (const match of sorted) {
		if (match.start >= cursor) {
			kept.push(match);
			cursor = match.end;
		}
	}

	return kept;
}

/**
 * Find every currency-bearing amount in `text`, resolve each to an ISO code via the
 * §6.2 chain, and parse the amount with that currency's decimal count. Pure — all
 * context is passed in. Each amount is matched independently, so ranges and sale
 * pairs yield one match each (§6.12).
 */
export function findPrices(
	text: string,
	context: CurrencyResolveContext
): PriceMatch[] {
	const results: PriceMatch[] = [];

	for (const raw of dedupeOverlaps(scan(text))) {
		const input = getCurrency(raw.marker)
			? { explicitCode: raw.marker }
			: { symbol: raw.marker };

		const currencyCode = resolveCurrency(input, context);

		if (currencyCode == null) {
			continue;
		}

		const amount = parseAmount(raw.num, {
			decimals: currencyDecimals(currencyCode),
		});

		if (amount == null || amount <= 0) {
			continue;
		}

		results.push({
			start: raw.start,
			end: raw.end,
			amount,
			currencyCode,
			raw: text.slice(raw.start, raw.end),
		});
	}

	return results.sort((a, b) => a.start - b.start);
}
