import { beforeEach, describe, expect, it } from "vite-plus/test";

import { createRenderer } from "./renderer";

function priceTextNode(html: string): Text {
	document.body.innerHTML = html;
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	return walker.nextNode() as Text;
}

beforeEach(() => {
	document.body.innerHTML = "";
});

describe("renderer.annotate — sibling injection without splitting (§5)", () => {
	it("inserts a badge host as the next sibling of the price text node", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>It costs $12.99</p>");
		const renderer = createRenderer();

		const inserted = renderer.annotate(anchor, {
			text: " (39m)",
			ariaLabel: "Life cost: 39 minutes",
		});

		expect(inserted).toBe(true);
		expect(anchor.nextSibling).not.toBeNull();
		expect((anchor.nextSibling as HTMLElement).getAttribute("data-ws3")).toBe(
			"1",
		);
	});

	it("never mutates the price's own text node", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>It costs $12.99</p>");
		createRenderer().annotate(anchor, { text: " (39m)", ariaLabel: "x" });

		expect(anchor.textContent).toBe("It costs $12.99");
		expect(anchor.nodeType).toBe(Node.TEXT_NODE);
	});
});

describe("renderer.annotate — shadow DOM and accessibility (§6.17)", () => {
	it("carries an open shadow root with the badge text", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>$5</p>");
		createRenderer().annotate(anchor, {
			text: " (15m)",
			ariaLabel: "Life cost: 15 minutes",
		});

		const host = anchor.nextSibling as HTMLElement;
		expect(host.shadowRoot).not.toBeNull();
		expect(host.shadowRoot?.textContent).toContain("(15m)");
	});

	it("exposes the spelled-out label and is inert", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>$5</p>");
		createRenderer().annotate(anchor, {
			text: " (15m)",
			ariaLabel: "Life cost: 15 minutes",
		});

		const host = anchor.nextSibling as HTMLElement;
		expect(host.getAttribute("aria-label")).toBe("Life cost: 15 minutes");
		expect(host.getAttribute("contenteditable")).toBe("false");
	});
});

describe("renderer.annotate — idempotency (§6.11)", () => {
	it("annotates a given anchor at most once", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>$5</p>");
		const renderer = createRenderer();

		expect(renderer.annotate(anchor, { text: " (15m)", ariaLabel: "x" })).toBe(
			true,
		);
		expect(renderer.annotate(anchor, { text: " (15m)", ariaLabel: "x" })).toBe(
			false,
		);
		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(1);
	});
});

describe("renderer.cleanup — restores the page (§5/§6.10)", () => {
	it("removes every badge host and leaves the original text intact", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>It costs $12.99</p>");
		const renderer = createRenderer();
		renderer.annotate(anchor, { text: " (39m)", ariaLabel: "x" });

		renderer.cleanup(document.body);

		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(0);
		expect(document.body.textContent).toBe("It costs $12.99");
	});

	it("allows re-annotation after cleanup", () => {
		expect.hasAssertions();
		const anchor = priceTextNode("<p>$5</p>");
		const renderer = createRenderer();
		renderer.annotate(anchor, { text: " (15m)", ariaLabel: "x" });
		renderer.cleanup(document.body);

		expect(renderer.annotate(anchor, { text: " (15m)", ariaLabel: "x" })).toBe(
			true,
		);
		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(1);
	});
});
