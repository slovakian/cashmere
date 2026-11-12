import type { CurrencyResolveContext } from "./currency-resolver";
import { scanForPrices } from "./dom-scanner";
import type { PriceMatch } from "./price-detector";
import { createRenderer } from "./renderer";
import type { BadgeContent, Renderer } from "./renderer";
import { createScheduler } from "./scheduler";
import type { Scheduler } from "./scheduler";

/** Page opt-out: the WageSav3 app carries this meta tag so the engine leaves it alone (§6.14). */
export const DISABLE_META_SELECTOR =
	'meta[name="wagesav3-extension"][content="disabled"]';

export interface EngineControllerDeps {
	/** Resolves the per-page currency context (settings + page locale/TLD). Re-read each scan. */
	resolveContext: () => CurrencyResolveContext;
	/** Turns a detected price into badge content, or null to skip it. */
	buildBadge: (match: PriceMatch) => BadgeContent | null;
	/** Root to scan. Default document.body. */
	root?: Element;
	/** Document to read the opt-out meta from. Default document. */
	doc?: Document;
	renderer?: Renderer;
	scheduler?: Scheduler;
}

export interface EngineController {
	isDisabled(): boolean;
	annotate(node: Node): void;
	rescan(): void;
	start(): void;
	stop(): void;
}

function toElement(node: Node): Element | null {
	if (node.nodeType === Node.ELEMENT_NODE) {
		// SAFETY: `nodeType === ELEMENT_NODE` implies an `Element` per DOM spec.
		return node as Element;
	}

	return node.parentElement;
}

export function createEngineController(
	deps: EngineControllerDeps
): EngineController {
	const doc = deps.doc ?? document;
	const root = deps.root ?? doc.body;
	const renderer = deps.renderer ?? createRenderer();

	let observer: MutationObserver | null = null;

	function isDisabled(): boolean {
		return doc.querySelector(DISABLE_META_SELECTOR) != null;
	}

	function annotate(node: Node): void {
		const element = toElement(node);

		if (element == null) {
			return;
		}

		const context = deps.resolveContext();

		for (const target of scanForPrices(element, context)) {
			for (const match of target.matches) {
				const content = deps.buildBadge(match);

				if (content == null) {
					continue;
				}

				// One badge per text-node anchor in v1 — we don't split nodes, so multiple
				// prices in a single text node share a sibling slot. First wins.
				if (renderer.annotate(target.anchor, content)) {
					break;
				}
			}
		}
	}

	function rescan(): void {
		renderer.cleanup(root);
		annotate(root);
	}

	// Default scheduler: each coalesced changed subtree is rescanned incrementally.
	const scheduler =
		deps.scheduler ??
		createScheduler({
			onFlush(nodes) {
				for (const node of nodes) {
					annotate(node);
				}
			},
		});

	function handleLocationChange(): void {
		rescan();
	}

	function start(): void {
		if (isDisabled()) {
			return;
		}

		rescan();

		observer = new MutationObserver((records) => {
			for (const record of records) {
				scheduler.notify(record.target);
			}
		});
		observer.observe(root, {
			subtree: true,
			childList: true,
			characterData: true,
		});

		doc.defaultView?.addEventListener(
			"wxt:locationchange",
			handleLocationChange
		);
	}

	function stop(): void {
		observer?.disconnect();
		observer = null;
		scheduler.dispose();
		doc.defaultView?.removeEventListener(
			"wxt:locationchange",
			handleLocationChange
		);
		renderer.cleanup(root);
	}

	return { isDisabled, annotate, rescan, start, stop };
}
