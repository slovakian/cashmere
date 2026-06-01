import { beforeEach, describe, expect, it } from "vite-plus/test";

import { scanForPrices } from "./dom-scanner";

const usd = { globalDefault: "USD" } as const;

beforeEach(() => {
	document.body.innerHTML = "";
});

function scan() {
	return scanForPrices(document.body, usd);
}

describe("scanForPrices — single text node path (Phase 1)", () => {
	it("finds a price in a plain text node and anchors to that node", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>Buy it for $12.99 today</p>";
		const targets = scan();

		expect(targets).toHaveLength(1);
		expect(targets[0]!.matches[0]).toMatchObject({
			amount: 12.99,
			currencyCode: "USD",
		});
		expect(targets[0]!.anchor.nodeType).toBe(Node.TEXT_NODE);
		expect(targets[0]!.anchor.textContent).toContain("$12.99");
	});

	it("returns nothing for text with no digits (cheap reject §6.16)", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>just some words here</p>";
		expect(scan()).toStrictEqual([]);
	});
});

describe("scanForPrices — never-touch contexts (§6.7)", () => {
	it.each([
		["<style>.x{}$5</style>", "style"],
		["<textarea>$5</textarea>", "textarea"],
		["<select><option>$5</option></select>", "option"],
		['<div contenteditable="true">$5</div>', "contenteditable"],
	])("skips text inside %s", (html) => {
		expect.hasAssertions();
		document.body.innerHTML = html;
		expect(scan()).toStrictEqual([]);
	});
});

describe("scanForPrices — self-collision (§6.11)", () => {
	it("never reads text inside an existing badge subtree", () => {
		expect.hasAssertions();
		document.body.innerHTML = '<span data-ws3="1">$5 (15m)</span>';
		expect(scan()).toStrictEqual([]);
	});
});

describe("scanForPrices — visibility gate (§6.8)", () => {
	it("skips a display:none subtree", () => {
		expect.hasAssertions();
		document.body.innerHTML = '<p style="display:none">$5</p>';
		expect(scan()).toStrictEqual([]);
	});

	it("annotates a visible price", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>$5</p>";
		expect(scan()).toHaveLength(1);
	});
});

describe("scanForPrices — fragmented prices (§6.5)", () => {
	it("groups a price split across sibling spans and anchors to the last segment", () => {
		expect.hasAssertions();
		document.body.innerHTML =
			'<span class="price"><span>$</span><span>15.99</span></span>';
		const targets = scan();

		expect(targets).toHaveLength(1);
		expect(targets[0]!.matches[0]).toMatchObject({
			amount: 15.99,
			currencyCode: "USD",
		});
		// The badge anchors to the segment that ends the price, not the "$" segment.
		expect(targets[0]!.anchor.textContent).toBe("15.99");
	});

	it("does not double-annotate a price already found in one text node", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<span class='price'><span>$15.99</span></span>";
		const targets = scan();
		expect(targets).toHaveLength(1);
		expect(targets[0]!.anchor.textContent).toBe("$15.99");
	});
});
