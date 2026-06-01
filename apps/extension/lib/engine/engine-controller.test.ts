import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { createEngineController } from "./engine-controller";
import { type PriceMatch } from "./price-detector";

const ctx = () => ({ globalDefault: "USD" });
const badge = (match: PriceMatch) => ({
	text: ` (${match.amount})`,
	ariaLabel: "x",
});

beforeEach(() => {
	document.head.innerHTML = "";
	document.body.innerHTML = "";
});

describe("engine-controller — self-exclusion (§6.14)", () => {
	it("reports disabled when the opt-out meta tag is present", () => {
		expect.hasAssertions();
		document.head.innerHTML =
			'<meta name="wageslav3-extension" content="disabled">';
		const controller = createEngineController({
			resolveContext: ctx,
			buildBadge: badge,
		});
		expect(controller.isDisabled()).toBe(true);
	});

	it("annotates nothing when start() runs on a disabled page", () => {
		expect.hasAssertions();
		document.head.innerHTML =
			'<meta name="wageslav3-extension" content="disabled">';
		document.body.innerHTML = "<p>$5</p>";
		createEngineController({ resolveContext: ctx, buildBadge: badge }).start();
		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(0);
	});
});

describe("engine-controller — annotate", () => {
	it("annotates a detected price under the given node", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>It costs $5</p>";
		const controller = createEngineController({
			resolveContext: ctx,
			buildBadge: badge,
		});

		controller.annotate(document.body);

		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(1);
	});

	it("skips annotation when buildBadge returns null", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>It costs $5</p>";
		const controller = createEngineController({
			resolveContext: ctx,
			buildBadge: () => null,
		});

		controller.annotate(document.body);

		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(0);
	});
});

describe("engine-controller — rescan (§6.10)", () => {
	it("removes existing badges then re-annotates with fresh content", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>$5</p>";
		let rate = 1;
		const controller = createEngineController({
			resolveContext: ctx,
			buildBadge: (m) => ({ text: ` (${m.amount * rate})`, ariaLabel: "x" }),
		});

		controller.annotate(document.body);
		expect(
			document.querySelector("[data-ws3]")?.shadowRoot?.textContent,
		).toContain("(5)");

		rate = 2;
		controller.rescan();

		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(1);
		expect(
			document.querySelector("[data-ws3]")?.shadowRoot?.textContent,
		).toContain("(10)");
	});
});

describe("engine-controller — start/stop lifecycle", () => {
	it("annotates on start and tears everything down on stop", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>$5</p>";
		const controller = createEngineController({
			resolveContext: ctx,
			buildBadge: badge,
		});

		controller.start();
		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(1);

		controller.stop();
		expect(document.querySelectorAll("[data-ws3]")).toHaveLength(0);
	});

	it("feeds mutations through the injected scheduler", () => {
		expect.hasAssertions();
		document.body.innerHTML = "<p>$5</p>";
		const notify = vi.fn();
		const scheduler = { notify, isBlacklisted: () => false, dispose: vi.fn() };
		const controller = createEngineController({
			resolveContext: ctx,
			buildBadge: badge,
			scheduler,
		});

		controller.start();
		const target = document.createElement("p");
		target.textContent = "$9";
		document.body.append(target);
		// MutationObserver delivers asynchronously; let the microtask run.
		return Promise.resolve().then(() => {
			expect(notify).toHaveBeenCalled();
			controller.stop();
		});
	});
});
