import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import { createScheduler } from "./scheduler";

beforeEach(() => {
	vi.useFakeTimers();
	document.body.innerHTML = "";
});
afterEach(() => {
	vi.useRealTimers();
});

describe("scheduler — coalescing + idle flush (§6.6)", () => {
	it("does not flush until the idle timeout elapses", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({ onFlush, idleTimeoutMs: 500 });
		const node = document.createElement("div");

		scheduler.notify(node);
		expect(onFlush).not.toHaveBeenCalled();

		vi.advanceTimersByTime(500);
		expect(onFlush).toHaveBeenCalledTimes(1);
	});

	it("coalesces many notifications into a single flush of unique nodes", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({ onFlush, idleTimeoutMs: 500 });
		const a = document.createElement("div");
		const b = document.createElement("div");

		scheduler.notify(a);
		scheduler.notify(a);
		scheduler.notify(b);
		vi.advanceTimersByTime(500);

		expect(onFlush).toHaveBeenCalledTimes(1);
		const nodes = onFlush.mock.calls[0]![0] as Node[];
		expect(new Set(nodes)).toStrictEqual(new Set([a, b]));
	});

	it("clears pending nodes between flushes", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({ onFlush, idleTimeoutMs: 500 });
		const a = document.createElement("div");

		scheduler.notify(a);
		vi.advanceTimersByTime(500);
		vi.advanceTimersByTime(500);

		expect(onFlush).toHaveBeenCalledTimes(1);
	});
});

describe("scheduler — high-frequency blacklist (§6.6)", () => {
	it("blacklists a node that mutates faster than the rate limit", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({
			onFlush,
			idleTimeoutMs: 500,
			rateLimit: 2,
			rateWindowMs: 1000,
		});
		const timer = document.createElement("div");

		// 3 mutations within the window exceeds a limit of 2/window.
		scheduler.notify(timer);
		scheduler.notify(timer);
		scheduler.notify(timer);

		expect(scheduler.isBlacklisted(timer)).toBe(true);
	});

	it("excludes a blacklisted node from the flush", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({
			onFlush,
			idleTimeoutMs: 500,
			rateLimit: 2,
			rateWindowMs: 1000,
		});
		const timer = document.createElement("div");

		scheduler.notify(timer);
		scheduler.notify(timer);
		scheduler.notify(timer);
		vi.advanceTimersByTime(500);

		const nodes = (onFlush.mock.calls[0]?.[0] as Node[] | undefined) ?? [];
		expect(nodes).not.toContain(timer);
	});

	it("blacklists descendants of a blacklisted node", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({
			onFlush,
			idleTimeoutMs: 500,
			rateLimit: 2,
			rateWindowMs: 1000,
		});
		const parent = document.createElement("div");
		const child = document.createElement("span");
		parent.append(child);
		document.body.append(parent);

		scheduler.notify(parent);
		scheduler.notify(parent);
		scheduler.notify(parent);

		expect(scheduler.isBlacklisted(child)).toBe(true);
	});

	it("keeps a node blacklisted permanently, even after the window passes", () => {
		expect.hasAssertions();
		const onFlush = vi.fn();
		const scheduler = createScheduler({
			onFlush,
			idleTimeoutMs: 500,
			rateLimit: 2,
			rateWindowMs: 1000,
		});
		const timer = document.createElement("div");

		scheduler.notify(timer);
		scheduler.notify(timer);
		scheduler.notify(timer);
		vi.advanceTimersByTime(5000);

		expect(scheduler.isBlacklisted(timer)).toBe(true);
	});
});
