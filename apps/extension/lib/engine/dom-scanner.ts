import type { CurrencyResolveContext } from "./currency-resolver";
import { findPrices } from "./price-detector";
import type { PriceMatch } from "./price-detector";
import { BADGE_ATTR } from "./renderer";

export interface AnnotationTarget {
	/** The text node the badge should be inserted after. */
	anchor: Text;
	/** Prices detected for this anchor. */
	matches: PriceMatch[];
}

/** Elements whose text is structural or editable and must never be annotated (§6.7). */
const REJECT_TAGS = new Set([
	"SCRIPT",
	"STYLE",
	"NOSCRIPT",
	"TEXTAREA",
	"INPUT",
	"SELECT",
	"OPTION",
]);

/** Concatenated text longer than this is unlikely to be a single fragmented price (§6.5). */
const FRAGMENT_TEXT_CAP = 120;

function isRejectedContext(node: Node): boolean {
	let el = node.parentElement;

	while (el != null) {
		if (REJECT_TAGS.has(el.tagName)) {
			return true;
		}

		const editable = el.getAttribute("contenteditable");

		if (editable === "" || editable === "true") {
			return true;
		}

		if (el.hasAttribute(BADGE_ATTR)) {
			return true;
		}

		el = el.parentElement;
	}

	return false;
}

function isHidden(node: Node): boolean {
	const view = node.ownerDocument?.defaultView;
	let el: Element | null = node.parentElement;

	while (el != null) {
		if (el.hasAttribute("hidden")) {
			return true;
		}

		const style = view?.getComputedStyle(el);

		if (
			style != null &&
			(style.display === "none" || style.visibility === "hidden")
		) {
			return true;
		}

		el = el.parentElement;
	}

	return false;
}

/**
 * A text node is in scope if it lives in an allowed, visible context. `requireDigit`
 * adds the cheap pass-1 reject; the fragmented pass keeps non-digit segments (the "$"
 * in `$`+`15.99`) so it can stitch them back together.
 */
function isCandidateText(node: Text, requireDigit: boolean): boolean {
	if (requireDigit && !/\d/.test(node.data)) {
		return false;
	}

	if (isRejectedContext(node)) {
		return false;
	}

	if (isHidden(node)) {
		return false;
	}

	return true;
}

function collectTextNodes(root: Node, requireDigit = true): Text[] {
	const view = root.ownerDocument?.defaultView ?? globalThis;

	const walker = (root.ownerDocument ?? document).createTreeWalker(
		root,
		view.NodeFilter.SHOW_TEXT,
		{
			acceptNode(node) {
				// SAFETY: Walker is restricted to `SHOW_TEXT` nodes.
				return isCandidateText(node as Text, requireDigit)
					? view.NodeFilter.FILTER_ACCEPT
					: view.NodeFilter.FILTER_REJECT;
			},
		}
	);

	const nodes: Text[] = [];
	let current: Node | null;

	while ((current = walker.nextNode()) != null) {
		// SAFETY: `nextNode` only yields nodes accepted by the text-only filter.
		nodes.push(current as Text);
	}

	return nodes;
}

interface Segment {
	node: Text;
	start: number;
	end: number;
}

/** Build the concatenated text of an element's candidate text nodes, with offset bookkeeping. */
function collectSegments(element: Element): {
	text: string;
	segments: Segment[];
} {
	const segments: Segment[] = [];
	let text = "";

	for (const node of collectTextNodes(element, false)) {
		const start = text.length;
		text += node.data;
		segments.push({ node, start, end: text.length });
	}

	return { text, segments };
}

function segmentsSpanned(segments: Segment[], match: PriceMatch): Segment[] {
	return segments.filter(
		(seg) => seg.start < match.end && seg.end > match.start
	);
}

/**
 * Walk `root`, returning every price to annotate and the text node to anchor it to.
 * Two passes: per-text-node (the common case), then a fragmented-grouping pass for
 * prices split across sibling elements (§6.5). Mutates nothing; dedupes so a price
 * is never annotated twice.
 */
export function scanForPrices(
	root: Element,
	context: CurrencyResolveContext
): AnnotationTarget[] {
	const targets: AnnotationTarget[] = [];
	const usedAnchors = new WeakSet<Text>();

	// Pass 1 — single text node.
	for (const node of collectTextNodes(root)) {
		const matches = findPrices(node.data, context);

		if (matches.length === 0) {
			continue;
		}

		targets.push({ anchor: node, matches });
		usedAnchors.add(node);
	}

	// Pass 2 — fragmented grouping. Deepest elements first so the tightest container wins.
	const elements = [...root.querySelectorAll("*")].filter(
		(el) => !REJECT_TAGS.has(el.tagName) && !el.hasAttribute(BADGE_ATTR)
	);

	elements.sort((a, b) => depth(b) - depth(a));

	for (const element of elements) {
		const textContent = element.textContent ?? "";

		if (textContent.length === 0 || textContent.length > FRAGMENT_TEXT_CAP) {
			continue;
		}

		if (!/\d/.test(textContent)) {
			continue;
		}

		const { text, segments } = collectSegments(element);

		if (segments.length < 2) {
			continue;
		} // single-segment prices were handled in pass 1

		for (const match of findPrices(text, context)) {
			const spanned = segmentsSpanned(segments, match);

			if (spanned.length < 2) {
				continue;
			} // not fragmented — already covered by pass 1

			const anchor = spanned.at(-1)!.node;

			if (usedAnchors.has(anchor)) {
				continue;
			}

			targets.push({ anchor, matches: [match] });
			usedAnchors.add(anchor);
		}
	}

	return targets;
}

function depth(el: Element): number {
	let d = 0;
	let cur: Element | null = el;

	while ((cur = cur.parentElement) != null) {
		d++;
	}

	return d;
}
