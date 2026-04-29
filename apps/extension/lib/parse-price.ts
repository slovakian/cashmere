import { DEFAULT_CURRENCY_CODE, getCurrencyOption } from "./currencies";

export interface PriceMatch {
	start: number;
	end: number;
	amount: number;
}

const NUMBER_SOURCE = String.raw`(\d{1,3}(?:\s*,\s*\d{3})*|\d+)(?:\s*\.\s*(\d{2}))?`;

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function currencyMarkers(currencyCode: string): string[] {
	const currency = getCurrencyOption(currencyCode);
	return [...new Set([currency.code, ...currency.symbols])]
		.filter((marker) => marker.length > 0)
		.toSorted((a, b) => b.length - a.length);
}

function amountFromParts(whole: string, cents: string | undefined): number {
	const units = Number.parseInt(whole.replaceAll(/\s|,/g, ""), 10);
	const fractional = cents != null ? Number.parseInt(cents, 10) / 100 : 0;
	return units + fractional;
}

function collectPriceMatches(text: string, re: RegExp, amountGroupOffset: number): PriceMatch[] {
	const results: PriceMatch[] = [];

	let match: RegExpExecArray | null;
	while ((match = re.exec(text)) !== null) {
		const amount = amountFromParts(match[amountGroupOffset]!, match[amountGroupOffset + 1]);
		if (amount <= 0) {
			continue;
		}

		results.push({
			start: match.index,
			end: match.index + match[0].length,
			amount,
		});
	}

	return results;
}

// Matches selected-currency amounts like $12, USD 12, 12 €, and fragmented DOM
// Variants such as "$ 12 . 99".
export function findPrices(
	text: string,
	currencyCode: string = DEFAULT_CURRENCY_CODE,
): PriceMatch[] {
	const markerSource = currencyMarkers(currencyCode).map(escapeRegExp).join("|");
	const prefixRe = new RegExp(String.raw`(?:${markerSource})\s*${NUMBER_SOURCE}(?=\D|$)`, "giu");
	const suffixRe = new RegExp(String.raw`${NUMBER_SOURCE}\s*(?:${markerSource})(?=\D|$)`, "giu");
	const byRange = new Map<string, PriceMatch>();

	for (const match of [
		...collectPriceMatches(text, prefixRe, 1),
		...collectPriceMatches(text, suffixRe, 1),
	]) {
		byRange.set(`${match.start}:${match.end}`, match);
	}

	return [...byRange.values()].toSorted((a, b) => a.start - b.start);
}
