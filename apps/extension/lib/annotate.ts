import { formatLifeCostAnnotation, formatWorkTimeInner } from "./format-time";
import type { AnnotationMode } from "./settings";
import { findPrices } from "./parse-price";
import { minutesToAfford } from "./wage";

export const LIFE_COST_ANNOTATION_CLASS = "wageslav3-life-cost";

const DATA_ORIGINAL = "data-wageslav3-original";
const DATA_MODE = "data-wageslav3-mode";
const DATA_REPLACE_CURRENCY = "data-wageslav3-replace-currency";

const DISALLOWED_PARENT_TAGS = new Set([
	"script",
	"style",
	"noscript",
	"textarea",
	"input",
	"select",
	"option",
]);

function isInsideLifeCostAnnotation(node: Node | null): boolean {
	let current: Node | null = node;
	while (current != null) {
		if (
			current instanceof HTMLElement &&
			current.classList.contains(LIFE_COST_ANNOTATION_CLASS)
		) {
			return true;
		}
		current = current.parentNode;
	}
	return false;
}

function isDisallowedContext(textNode: Text): boolean {
	let parent: Node | null = textNode.parentNode;
	while (parent != null) {
		if (parent instanceof HTMLElement) {
			if (isInsideLifeCostAnnotation(parent)) {
				return true;
			}
			const tag = parent.tagName.toLowerCase();
			if (DISALLOWED_PARENT_TAGS.has(tag)) {
				return true;
			}
			if (parent.isContentEditable) {
				return true;
			}
		}
		parent = parent.parentNode;
	}
	return false;
}

function nextTextNeedsScan(textNode: Text): boolean {
	return textNode.data.includes("$");
}

/** Same mode (and replace currency style) as our span sibling. */
function isAlreadyAnnotated(
	textNode: Text,
	matchEndOffset: number,
	mode: AnnotationMode,
	replaceCurrencyPrefix: boolean,
): boolean {
	const afterInNode = textNode.data.slice(matchEndOffset);
	if (afterInNode.length > 0) {
		return false;
	}
	const next = textNode.nextSibling;
	if (!(next instanceof HTMLElement && next.classList.contains(LIFE_COST_ANNOTATION_CLASS))) {
		return false;
	}
	if (next.getAttribute(DATA_MODE) !== mode) {
		return false;
	}
	if (mode === "replace") {
		return next.getAttribute(DATA_REPLACE_CURRENCY) === (replaceCurrencyPrefix ? "1" : "0");
	}
	return true;
}

/**
 * Removes Life Cost markup and restores USD price text so settings can be re-applied.
 * Call on full reset (settings change, navigation). Do not run on every mutation tick.
 */
export function cleanupLifeCostAnnotations(root: ParentNode): void {
	const spans = root.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
	for (const el of [...spans].reverse()) {
		if (!(el instanceof HTMLElement)) {
			continue;
		}
		const original = el.getAttribute(DATA_ORIGINAL);
		const mode = el.getAttribute(DATA_MODE);
		const parent = el.parentNode;
		if (parent == null) {
			continue;
		}

		if (mode === "replace" && original != null) {
			parent.replaceChild(document.createTextNode(original), el);
		} else {
			el.remove();
		}
	}
}

/**
 * Split `textNode` at the first price in `data`, insert Life Cost span, then recurse on before/after segments.
 */
function processTextNodeForPrices(
	textNode: Text,
	hourlyRate: number,
	mode: AnnotationMode,
	replaceCurrencyPrefix: boolean,
): void {
	const { data } = textNode;
	if (!data.includes("$")) {
		return;
	}

	const matches = findPrices(data);
	if (matches.length === 0) {
		return;
	}

	const first = matches[0]!;
	const { start, end, amount } = first;

	if (isAlreadyAnnotated(textNode, end, mode, replaceCurrencyPrefix)) {
		const before = data.slice(0, start);
		if (before.includes("$")) {
			const beforeNode = document.createTextNode(before);
			textNode.parentNode!.insertBefore(beforeNode, textNode);
			textNode.data = data.slice(start);
			processTextNodeForPrices(textNode, hourlyRate, mode, replaceCurrencyPrefix);
		}
		return;
	}

	if (textNode.parentNode == null) {
		return;
	}

	const before = data.slice(0, start);
	const price = data.slice(start, end);
	const after = data.slice(end);

	const minutes = minutesToAfford(amount, hourlyRate);
	const span = document.createElement("span");
	span.className = LIFE_COST_ANNOTATION_CLASS;
	span.setAttribute(DATA_ORIGINAL, price);
	span.setAttribute(DATA_MODE, mode);
	if (mode === "replace") {
		span.setAttribute(DATA_REPLACE_CURRENCY, replaceCurrencyPrefix ? "1" : "0");
	}
	span.setAttribute("aria-label", `Life Cost: ${formatWorkTimeInner(minutes)}`);

	if (mode === "append") {
		span.textContent = formatLifeCostAnnotation(minutes);
	} else {
		const inner = formatWorkTimeInner(minutes);
		span.textContent = replaceCurrencyPrefix ? `$${inner}` : inner;
	}

	const frag = document.createDocumentFragment();
	if (before.length > 0) {
		frag.appendChild(document.createTextNode(before));
	}
	if (mode === "append") {
		frag.appendChild(document.createTextNode(price));
		frag.appendChild(span);
	} else {
		frag.appendChild(span);
	}
	if (after.length > 0) {
		frag.appendChild(document.createTextNode(after));
	}

	textNode.replaceWith(frag);

	const afterNode = span.nextSibling instanceof Text ? span.nextSibling : null;
	const beforeNode = span.previousSibling instanceof Text ? span.previousSibling : null;

	if (afterNode != null && nextTextNeedsScan(afterNode)) {
		processTextNodeForPrices(afterNode, hourlyRate, mode, replaceCurrencyPrefix);
	}
	if (beforeNode != null && nextTextNeedsScan(beforeNode)) {
		processTextNodeForPrices(beforeNode, hourlyRate, mode, replaceCurrencyPrefix);
	}
}

export interface AnnotateOptions {
	mode: AnnotationMode;
	/** In replace mode: show `$1h` vs `1h`. Default true. */
	replaceCurrencyPrefix?: boolean;
}

export function annotatePage(root: Node, hourlyRate: number, options: AnnotateOptions): void {
	const { mode } = options;
	const replaceCurrencyPrefix = options.replaceCurrencyPrefix ?? true;
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			if (!(node instanceof Text) || node.data.length === 0) {
				return NodeFilter.FILTER_SKIP;
			}
			if (!node.data.includes("$")) {
				return NodeFilter.FILTER_REJECT;
			}
			if (isDisallowedContext(node)) {
				return NodeFilter.FILTER_REJECT;
			}
			return NodeFilter.FILTER_ACCEPT;
		},
	});

	const targets: Text[] = [];
	let n: Node | null;
	while ((n = walker.nextNode()) !== null) {
		targets.push(n as Text);
	}

	for (const textNode of targets) {
		if (!textNode.isConnected || !textNode.parentNode) {
			continue;
		}
		if (isDisallowedContext(textNode)) {
			continue;
		}
		processTextNodeForPrices(textNode, hourlyRate, mode, replaceCurrencyPrefix);
	}
}
