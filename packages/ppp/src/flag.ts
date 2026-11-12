// ISO 3166-1 alpha-2 → regional-indicator emoji. Pure, data-free.
// "TH" → 🇹🇭. Each ASCII letter maps to its regional-indicator codepoint
// (A = U+1F1E6). Returns "" for anything that is not two ASCII letters.
const REGIONAL_INDICATOR_A = 0x1_f1_e6;
const ASCII_A = 0x41; // "A"

export function flagEmoji(code: string): string {
	if (typeof code !== "string" || code.length !== 2) {
		return "";
	}

	const upper = code.toUpperCase();
	let out = "";

	for (const char of upper) {
		const offset = char.charCodeAt(0) - ASCII_A;

		if (offset < 0 || offset > 25) {
			return "";
		}

		out += String.fromCodePoint(REGIONAL_INDICATOR_A + offset);
	}

	return out;
}
