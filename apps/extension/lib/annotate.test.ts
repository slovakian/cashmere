import { describe, expect, it } from "vite-plus/test";

import { LIFE_COST_ANNOTATION_CLASS, annotatePage, cleanupLifeCostAnnotations } from "./annotate";
import { WAGE_PER_HOUR } from "./wage";

const ONE = 1;
const TWO = 2;

describe("annotatePage", () => {
	it("inserts parenthesized work time after a USD price and is idempotent", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="t">Only <span class="x">$12.99</span> today.</p>`;

		annotatePage(document.body, WAGE_PER_HOUR);

		const p = document.getElementById("t")!;
		const spans = p.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(ONE);
		expect(spans[0]?.textContent).toBe(" (38m)");
		expect(p.textContent).toContain("$12.99");
		expect(p.textContent).toContain("(38m)");

		annotatePage(document.body, WAGE_PER_HOUR);
		expect(p.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`)).toHaveLength(ONE);
	});

	it("cleanup removes annotations only and restores original price text", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="a">Costs $12</p>`;

		annotatePage(document.body, WAGE_PER_HOUR);

		expect(document.getElementById("a")?.textContent).toContain("(36m)");

		cleanupLifeCostAnnotations(document.body);
		expect(document.getElementById("a")?.textContent).toBe("Costs $12");
	});

	it("handles multiple prices on one line (left-to-right)", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="multi">Compare $15 and $9.99</p>`;

		annotatePage(document.body, WAGE_PER_HOUR);

		const el = document.getElementById("multi")!;
		expect((el.innerHTML.match(/wageslav3-life-cost/g) ?? []).length).toBe(TWO);

		const spans = el.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(TWO);
		expect(el.textContent).toContain("(45m)");
		expect(el.textContent).toContain("(29m)");
		expect(el.textContent).toContain("$15");
		expect(el.textContent).toContain("$9.99");
	});

	it("annotates prices in the selected currency", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="eur">Only €10 today. Not $10.</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, "EUR");

		const el = document.getElementById("eur")!;
		expect(el.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`)).toHaveLength(ONE);
		expect(el.textContent).toContain("€10 (30m)");
		expect(el.textContent).toContain("Not $10.");
	});

	it("handles Amazon-style prices split across child spans", () => {
		expect.hasAssertions();
		document.body.innerHTML = `
			<span id="price" class="a-price">
				<span class="a-price-symbol">$</span><span class="a-price-whole">12</span><span class="a-price-decimal">.</span><span class="a-price-fraction">99</span>
			</span>
		`;

		annotatePage(document.body, WAGE_PER_HOUR);

		const price = document.getElementById("price")!;
		const spans = price.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(ONE);
		expect(spans[0]?.textContent).toBe(" (38m)");
		expect(price.textContent).toContain("$12.99");

		annotatePage(document.body, WAGE_PER_HOUR);
		expect(price.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`)).toHaveLength(ONE);
	});

	it("handles fragmented prices with formatting whitespace between DOM nodes", () => {
		expect.hasAssertions();
		document.body.innerHTML = `
			<span id="price">
				<span>$</span>
				<span>12</span>
				<span>.</span>
				<span>99</span>
			</span>
		`;

		annotatePage(document.body, WAGE_PER_HOUR);

		const price = document.getElementById("price")!;
		const spans = price.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(ONE);
		expect(spans[0]?.textContent).toBe(" (38m)");
	});

	it("skips script and textarea content", () => {
		expect.hasAssertions();
		document.body.innerHTML = `
      <script id="s">var x = "$12.99"</script>
      <textarea id="ta">$99.00</textarea>
      <p id="ok">See $5</p>
    `;

		annotatePage(document.body, WAGE_PER_HOUR);

		expect(document.getElementById("s")!.textContent).toBe('var x = "$12.99"');
		expect(document.getElementById("ta")!.textContent).toBe("$99.00");
		const ok = document.getElementById("ok")!;
		expect(ok.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`)).toHaveLength(ONE);
	});
});
