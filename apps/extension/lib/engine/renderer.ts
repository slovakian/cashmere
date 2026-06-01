/**
 * The renderer is the ONLY writer to the page (§5). It injects a Shadow-DOM badge as
 * a *sibling* of the price text node — it never splits the price's own text node, so
 * React/Vue/Svelte keep their text-node references intact and don't desync.
 */

export interface BadgeContent {
	/** Visible badge text, e.g. " (39m)". */
	text: string;
	/** Spelled-out accessible label, e.g. "Life cost: 39 minutes". */
	ariaLabel: string;
}

/** Marks an injected badge host so the scanner can reject our own subtree (§6.11). */
export const BADGE_ATTR = "data-ws3";

const BADGE_STYLE = `
:host { all: initial; }
.ws3-badge {
	font: inherit;
	font-size: 0.85em;
	opacity: 0.75;
	margin-inline-start: 0.15em;
	white-space: nowrap;
	color: currentColor;
}
@media (prefers-color-scheme: dark) { .ws3-badge { opacity: 0.8; } }
`;

export interface Renderer {
	/** Insert a badge after `anchor`. Returns false if the anchor was already annotated. */
	annotate(anchor: Node, content: BadgeContent): boolean;
	/** Remove every badge host under `root` and reset idempotency state. */
	cleanup(root: ParentNode): void;
}

export function createRenderer(): Renderer {
	// Replaced on cleanup so a removed badge can be re-injected on the next scan (§5).
	let annotated = new WeakSet<Node>();

	function annotate(anchor: Node, content: BadgeContent): boolean {
		if (annotated.has(anchor)) return false;
		const parent = anchor.parentNode;
		if (parent == null) return false;

		const host = document.createElement("span");
		host.setAttribute(BADGE_ATTR, "1");
		host.setAttribute("contenteditable", "false");
		host.setAttribute("aria-label", content.ariaLabel);

		const shadow = host.attachShadow({ mode: "open" });
		const style = document.createElement("style");
		style.textContent = BADGE_STYLE;
		const badge = document.createElement("span");
		badge.className = "ws3-badge";
		badge.setAttribute("aria-hidden", "true");
		badge.textContent = content.text;
		shadow.append(style, badge);

		parent.insertBefore(host, anchor.nextSibling);
		annotated.add(anchor);
		return true;
	}

	function cleanup(root: ParentNode): void {
		for (const host of root.querySelectorAll(`[${BADGE_ATTR}]`)) {
			host.remove();
		}
		annotated = new WeakSet();
	}

	return { annotate, cleanup };
}
