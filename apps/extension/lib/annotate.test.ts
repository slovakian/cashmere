import { describe, expect, it } from "vitest";

import { LIFE_COST_ANNOTATION_CLASS, annotatePage, cleanupLifeCostAnnotations } from "./annotate";
import { WAGE_PER_HOUR } from "./wage";

const ONE = 1;
const TWO = 2;

describe("annotatePage", () => {
	it("append inserts parenthesized work time after a USD price and is idempotent", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="t">Only <span class="x">$12.99</span> today.</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "append" });

		const p = document.getElementById("t")!;
		const spans = p.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(ONE);
		expect(spans[0]?.textContent).toBe(" (38m)");
		expect(spans[0]?.getAttribute("data-wageslav3-mode")).toBe("append");
		expect(p.textContent).toContain("$12.99");
		expect(p.textContent).toContain("(38m)");

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "append" });
		expect(p.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`)).toHaveLength(ONE);
	});

	it("replace swaps the USD token for dollar-prefixed work time ($1h) by default", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="r">Costs $20</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "replace", replaceCurrencyPrefix: true });

		const p = document.getElementById("r")!;
		const spans = p.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(ONE);
		expect(spans[0]?.textContent).toBe("$1h");
		expect(spans[0]?.getAttribute("data-wageslav3-mode")).toBe("replace");
		expect(spans[0]?.getAttribute("data-wageslav3-replace-currency")).toBe("1");
		expect(p.textContent).toBe("Costs $1h");
	});

	it("replace without currency prefix shows time only", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="r2">Costs $20</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "replace", replaceCurrencyPrefix: false });

		const p = document.getElementById("r2")!;
		const spans = p.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(ONE);
		expect(spans[0]?.textContent).toBe("1h");
		expect(spans[0]?.getAttribute("data-wageslav3-replace-currency")).toBe("0");
		expect(p.textContent).toBe("Costs 1h");
		expect(p.textContent?.includes("$")).toBe(false);
	});

	it("cleanup restores replace mode price text when settings change semantics", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="c">Costs $20</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, {
			mode: "replace",
			replaceCurrencyPrefix: true,
		});
		expect(document.getElementById("c")?.textContent).toBe("Costs $1h");

		cleanupLifeCostAnnotations(document.body);
		expect(document.getElementById("c")?.textContent).toBe("Costs $20");
	});

	it("append mode cleanup removes annotations only", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="a">Costs $12</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "append" });

		expect(document.getElementById("a")?.textContent).toContain("(36m)");

		cleanupLifeCostAnnotations(document.body);
		expect(document.getElementById("a")?.textContent).toBe("Costs $12");
	});

	it("handles multiple prices on one line (left-to-right)", () => {
		expect.hasAssertions();
		document.body.innerHTML = `<p id="multi">Compare $15 and $9.99</p>`;

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "append" });

		const el = document.getElementById("multi")!;
		expect((el.innerHTML.match(/wageslav3-life-cost/g) ?? []).length).toBe(TWO);

		const spans = el.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`);
		expect(spans).toHaveLength(TWO);
		expect(el.textContent).toContain("(45m)");
		expect(el.textContent).toContain("(29m)");
		expect(el.textContent).toContain("$15");
		expect(el.textContent).toContain("$9.99");
	});

	it("skips script and textarea content", () => {
		expect.hasAssertions();
		document.body.innerHTML = `
      <script id="s">var x = "$12.99"</script>
      <textarea id="ta">$99.00</textarea>
      <p id="ok">See $5</p>
    `;

		annotatePage(document.body, WAGE_PER_HOUR, { mode: "append" });

		expect(document.getElementById("s")!.textContent).toBe('var x = "$12.99"');
		expect(document.getElementById("ta")!.textContent).toBe("$99.00");
		const ok = document.getElementById("ok")!;
		expect(ok.querySelectorAll(`.${LIFE_COST_ANNOTATION_CLASS}`)).toHaveLength(ONE);
	});
});
