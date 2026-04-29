export interface PriceMatch {
	start: number;
	end: number;
	amount: number;
}

// Matches $12, $12.99, $1,234.56, $ 5, and DOM-joined variants like "$ 12 . 99".
// Ends before another digit/dot extends the number.
const PRICE_RE = /\$\s*(\d{1,3}(?:\s*,\s*\d{3})*|\d+)(?:\s*\.\s*(\d{2}))?(?=\D|$)/g;

export function findPrices(text: string): PriceMatch[] {
	const results: PriceMatch[] = [];
	PRICE_RE.lastIndex = 0;

	let match: RegExpExecArray | null;
	while ((match = PRICE_RE.exec(text)) !== null) {
		const dollars = Number.parseInt(match[1]!.replaceAll(/\s|,/g, ""), 10);
		const cents = match[2] != null ? Number.parseInt(match[2], 10) / 100 : 0;
		const amount = dollars + cents;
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
