import { DEFAULT_DECIMALS } from "./currency-registry";

export interface ParseAmountOptions {
	/** The resolved currency's decimal count (USD 2, JPY 0, BHD 3). Default 2. */
	decimals?: number;
}

/** Grouping whitespace: space, NBSP, thin space, narrow NBSP, figure space, hair space. */
const GROUPING_SPACE = /[\s     ]/g;

/** Maps a non-Latin digit code point to its ASCII equivalent, or null if it is not a digit. */
function asciiDigit(ch: string): string | null {
	const cp = ch.codePointAt(0);

	if (cp == null) {
		return null;
	}

	if (cp >= 0x30 && cp <= 0x39) {
		return ch;
	} // ASCII 0-9

	if (cp >= 0x06_60 && cp <= 0x06_69) {
		return String(cp - 0x06_60);
	} // Arabic-Indic

	if (cp >= 0x06_f0 && cp <= 0x06_f9) {
		return String(cp - 0x06_f0);
	} // Persian

	if (cp >= 0xff_10 && cp <= 0xff_19) {
		return String(cp - 0xff_10);
	} // Fullwidth

	return null;
}

/** Normalise every digit to ASCII; non-digits pass through unchanged. */
function normaliseDigits(raw: string): string {
	let out = "";

	for (const ch of raw) {
		out += asciiDigit(ch) ?? ch;
	}

	return out;
}

/** Decide a single-separator token: is the separator a decimal point or a group separator? */
function parseSingleSeparator(
	value: string,
	separator: string,
	decimals: number
): number {
	const parts = value.split(separator);

	if (parts.length > 2) {
		// e.g. "1.234.567" or Indian "1,23,456" — only grouping can repeat.
		return Number(parts.join(""));
	}

	// SAFETY: Called only when the value contains a separator (one or two segments).
	const left = parts[0] ?? "";
	const right = parts[1] ?? "";

	// Zero-decimal currencies have no fraction: the separator must be grouping (§6.4).
	if (decimals === 0) {
		return Number(left + right);
	}

	// Rule 2: exactly the currency's decimal count of trailing digits → decimal.
	if (right.length === decimals) {
		return Number(`${left}.${right}`);
	}

	// Rule 3: a clean three-digit group that is not a valid decimal → grouping.
	if (right.length === 3) {
		return Number(left + right);
	}

	// Rule 4: a short, non-grouping trailing run (e.g. "12,5") reads as a decimal.
	return Number(`${left}.${right}`);
}

/**
 * Turn a numeric token into a Number using the separator-disambiguation rules in §6.1.
 * Pure: no DOM, no globals. Returns null for empty or non-numeric input.
 */
export function parseAmount(
	raw: string,
	opts: ParseAmountOptions = {}
): number | null {
	const decimals = opts.decimals ?? DEFAULT_DECIMALS;

	const normalised = normaliseDigits(raw.trim()).replaceAll(GROUPING_SPACE, "");

	if (normalised.length === 0) {
		return null;
	}

	// Only digits and the two separators are valid at this point.
	if (!/^[0-9.,]+$/.test(normalised)) {
		return null;
	}

	if (!/[0-9]/.test(normalised)) {
		return null;
	}

	const hasDot = normalised.includes(".");
	const hasComma = normalised.includes(",");

	let value: number;

	if (hasDot && hasComma) {
		// Rule 1: the rightmost of the two is the decimal separator.
		const decimalSep =
			normalised.lastIndexOf(".") > normalised.lastIndexOf(",") ? "." : ",";

		const groupSep = decimalSep === "." ? "," : ".";
		value = Number(
			normalised.split(groupSep).join("").replace(decimalSep, ".")
		);
	} else if (hasDot) {
		value = parseSingleSeparator(normalised, ".", decimals);
	} else if (hasComma) {
		value = parseSingleSeparator(normalised, ",", decimals);
	} else {
		value = Number(normalised);
	}

	return Number.isFinite(value) ? value : null;
}
