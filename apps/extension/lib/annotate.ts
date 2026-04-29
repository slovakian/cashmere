import { DEFAULT_CURRENCY_CODE, getCurrencyOption } from "./currencies";
import { formatLifeCostAnnotation, formatWorkTimeInner } from "./format-time";
import { findPrices } from "./parse-price";
import { minutesToAfford } from "./wage";

export const LIFE_COST_ANNOTATION_CLASS = "wageslav3-life-cost";

const MAX_FRAGMENTED_PRICE_TEXT_LENGTH = 120;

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
		if (current instanceof HTMLElement && current.classList.contains(LIFE_COST_ANNOTATION_CLASS)) {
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

function textContainsCurrencyMarker(text: string, currencyCode: string): boolean {
	const currency = getCurrencyOption(currencyCode);
	const lowerText = text.toLowerCase();
	return [currency.code, ...currency.symbols].some((marker) =>
		lowerText.includes(marker.toLowerCase()),
	);
}

function nextTextNeedsScan(textNode: Text, currencyCode: string): boolean {
	return textContainsCurrencyMarker(textNode.data, currencyCode);
}

function elementContainsLifeCostAnnotation(element: Element): boolean {
	return element.querySelector(`.${LIFE_COST_ANNOTATION_CLASS}`) != null;
}

function createAnnotationSpan(amount: number, hourlyRate: number): HTMLSpanElement {
	const minutes = minutesToAfford(amount, hourlyRate);
	const span = document.createElement("span");
	span.className = LIFE_COST_ANNOTATION_CLASS;
	span.setAttribute("aria-label", `Life Cost: ${formatWorkTimeInner(minutes)}`);
	span.textContent = formatLifeCostAnnotation(minutes);
	return span;
}

interface TextSegment {
	node: Text;
	start: number;
	end: number;
}

function collectTextSegments(element: Element): { segments: TextSegment[]; text: string } {
	const segments: TextSegment[] = [];
	let text = "";
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			if (!(node instanceof Text) || node.data.length === 0) {
				return NodeFilter.FILTER_REJECT;
			}
			if (isDisallowedContext(node)) {
				return NodeFilter.FILTER_REJECT;
			}
			return NodeFilter.FILTER_ACCEPT;
		},
	});

	let n: Node | null;
	while ((n = walker.nextNode()) !== null) {
		const node = n as Text;
		const start = text.length;
		text += node.data;
		segments.push({ node, start, end: text.length });
	}

	return { segments, text };
}

function insertAfterTextOffset(textNode: Text, offset: number, span: HTMLSpanElement): void {
	const parent = textNode.parentNode;
	if (parent == null) {
		return;
	}

	if (offset < textNode.data.length) {
		const after = textNode.splitText(offset);
		parent.insertBefore(span, after);
		return;
	}

	parent.insertBefore(span, textNode.nextSibling);
}

function textSegmentIndexAtOffset(segments: TextSegment[], offset: number): number {
	return segments.findIndex((segment) => offset >= segment.start && offset < segment.end);
}

function textSegmentIndexEndingAtOffset(segments: TextSegment[], offset: number): number {
	for (let index = segments.length - 1; index >= 0; index -= 1) {
		const segment = segments[index]!;
		if (offset > segment.start && offset <= segment.end) {
			return index;
		}
	}
	return -1;
}

function processFragmentedElementForPrices(
	element: Element,
	hourlyRate: number,
	currencyCode: string,
): void {
	if (elementContainsLifeCostAnnotation(element)) {
		return;
	}

	const { segments, text } = collectTextSegments(element);
	if (segments.length < 2 || text.length > MAX_FRAGMENTED_PRICE_TEXT_LENGTH) {
		return;
	}

	const matches = findPrices(text, currencyCode).filter((match) => {
		const firstIndex = textSegmentIndexAtOffset(segments, match.start);
		const lastIndex = textSegmentIndexEndingAtOffset(segments, match.end);
		return firstIndex >= 0 && lastIndex >= 0 && firstIndex !== lastIndex;
	});

	for (const match of matches.toReversed()) {
		const firstIndex = textSegmentIndexAtOffset(segments, match.start);
		const lastIndex = textSegmentIndexEndingAtOffset(segments, match.end);
		if (firstIndex < 0 || lastIndex < 0 || firstIndex === lastIndex) {
			continue;
		}

		const span = createAnnotationSpan(match.amount, hourlyRate);
		const last = segments[lastIndex]!;
		insertAfterTextOffset(last.node, match.end - last.start, span);
	}
}

function nodeDepth(node: Node): number {
	let depth = 0;
	let current: Node | null = node;
	while (current.parentNode != null) {
		depth += 1;
		current = current.parentNode;
	}
	return depth;
}

function collectFragmentedPriceCandidates(root: Node, currencyCode: string): Element[] {
	const candidates = new Set<Element>();
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			if (!(node instanceof Text) || !textContainsCurrencyMarker(node.data, currencyCode)) {
				return NodeFilter.FILTER_REJECT;
			}
			if (isDisallowedContext(node)) {
				return NodeFilter.FILTER_REJECT;
			}
			return NodeFilter.FILTER_ACCEPT;
		},
	});

	let n: Node | null;
	while ((n = walker.nextNode()) !== null) {
		let element = n.parentElement;
		while (element != null) {
			if (isInsideLifeCostAnnotation(element)) {
				break;
			}
			const text = element.textContent ?? "";
			if (text.length > MAX_FRAGMENTED_PRICE_TEXT_LENGTH) {
				break;
			}
			if (textContainsCurrencyMarker(text, currencyCode)) {
				candidates.add(element);
			}
			if (element === root) {
				break;
			}
			element = element.parentElement;
		}
	}

	return [...candidates].toSorted((a, b) => nodeDepth(b) - nodeDepth(a));
}

function processFragmentedPrices(root: Node, hourlyRate: number, currencyCode: string): void {
	for (const element of collectFragmentedPriceCandidates(root, currencyCode)) {
		if (!element.isConnected || elementContainsLifeCostAnnotation(element)) {
			continue;
		}
		processFragmentedElementForPrices(element, hourlyRate, currencyCode);
	}
}

function isAlreadyAnnotated(textNode: Text, matchEndOffset: number): boolean {
	const afterInNode = textNode.data.slice(matchEndOffset);
	if (afterInNode.length > 0) {
		return false;
	}
	const next = textNode.nextSibling;
	return next instanceof HTMLElement && next.classList.contains(LIFE_COST_ANNOTATION_CLASS);
}

/**
 * Removes Life Cost markup and restores USD price text so settings can be re-applied.
 * Call on full reset (settings change, navigation). Do not run on every mutation tick.
 */
export function cleanupLifeCostAnnotations(root: ParentNode): void {
	const spans = root.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
	for (const el of [...spans].toReversed()) {
		if (!(el instanceof HTMLElement)) {
			continue;
		}
		const parent = el.parentNode;
		if (parent == null) {
			continue;
		}
		el.remove();
	}
}

/**
 * Split `textNode` at the first price in `data`, insert Life Cost span, then recurse on before/after segments.
 */
function processTextNodeForPrices(textNode: Text, hourlyRate: number, currencyCode: string): void {
	const { data } = textNode;
	if (!textContainsCurrencyMarker(data, currencyCode)) {
		return;
	}

	const matches = findPrices(data, currencyCode);
	if (matches.length === 0) {
		return;
	}

	const first = matches[0]!;
	const { start, end, amount } = first;

	if (isAlreadyAnnotated(textNode, end)) {
		const before = data.slice(0, start);
		if (textContainsCurrencyMarker(before, currencyCode)) {
			const beforeNode = document.createTextNode(before);
			textNode.parentNode!.insertBefore(beforeNode, textNode);
			textNode.data = data.slice(start);
			processTextNodeForPrices(textNode, hourlyRate, currencyCode);
		}
		return;
	}

	if (textNode.parentNode == null) {
		return;
	}

	const before = data.slice(0, start);
	const price = data.slice(start, end);
	const after = data.slice(end);

	const span = createAnnotationSpan(amount, hourlyRate);

	const frag = document.createDocumentFragment();
	if (before.length > 0) {
		frag.appendChild(document.createTextNode(before));
	}
	frag.appendChild(document.createTextNode(price));
	frag.appendChild(span);
	if (after.length > 0) {
		frag.appendChild(document.createTextNode(after));
	}

	textNode.replaceWith(frag);

	const afterNode = span.nextSibling instanceof Text ? span.nextSibling : null;
	const beforeNode = span.previousSibling instanceof Text ? span.previousSibling : null;

	if (afterNode != null && nextTextNeedsScan(afterNode, currencyCode)) {
		processTextNodeForPrices(afterNode, hourlyRate, currencyCode);
	}
	if (beforeNode != null && nextTextNeedsScan(beforeNode, currencyCode)) {
		processTextNodeForPrices(beforeNode, hourlyRate, currencyCode);
	}
}

export function annotatePage(
	root: Node,
	hourlyRate: number,
	currencyCode = DEFAULT_CURRENCY_CODE,
): void {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			if (!(node instanceof Text) || node.data.length === 0) {
				return NodeFilter.FILTER_SKIP;
			}
			if (!textContainsCurrencyMarker(node.data, currencyCode)) {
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
		processTextNodeForPrices(textNode, hourlyRate, currencyCode);
	}

	processFragmentedPrices(root, hourlyRate, currencyCode);
}
