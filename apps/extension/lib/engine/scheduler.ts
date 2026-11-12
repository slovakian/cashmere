/**
 * The scheduler is the freeze defence (§6.6). It coalesces MutationObserver bursts
 * into a single idle-time flush, and permanently blacklists any node that mutates
 * faster than the rate limit (timers, tickers, our own earnings clock) so we stop
 * chasing it.
 */

export interface SchedulerOptions {
	/** Called once per flush with the coalesced, non-blacklisted changed subtrees. */
	onFlush: (nodes: Node[]) => void;
	/** Idle flush fallback delay, ms. Default 500. */
	idleTimeoutMs?: number;
	/** Mutations within `rateWindowMs` above this count blacklist the node. Default 2. */
	rateLimit?: number;
	/** Rolling window for the mutation-rate counter, ms. Default 1000. */
	rateWindowMs?: number;
	/** Clock source, injectable for tests. Default Date.now. */
	now?: () => number;
}

export interface Scheduler {
	/** Record a changed subtree: counts toward the rate limit, then enqueues a flush. */
	notify(node: Node): void;
	/** True if `node` or any ancestor has been blacklisted. */
	isBlacklisted(node: Node): boolean;
	/** Cancel any pending flush and stop scheduling. */
	dispose(): void;
}

type IdleHandle = ReturnType<typeof setTimeout>;

function scheduleIdle(cb: () => void, timeoutMs: number): () => void {
	if (typeof requestIdleCallback === "function") {
		const handle = requestIdleCallback(
			() => {
				cb();
			},
			{ timeout: timeoutMs }
		);

		return () => {
			cancelIdleCallback(handle);
		};
	}

	const handle: IdleHandle = setTimeout(cb, timeoutMs);

	return () => {
		clearTimeout(handle);
	};
}

export function createScheduler(options: SchedulerOptions): Scheduler {
	const { onFlush } = options;
	const idleTimeoutMs = options.idleTimeoutMs ?? 500;
	const rateLimit = options.rateLimit ?? 2;
	const rateWindowMs = options.rateWindowMs ?? 1000;
	const now = options.now ?? (() => Date.now());

	const pending = new Set<Node>();
	const blacklist = new WeakSet<Node>();
	const mutationTimes = new WeakMap<Node, number[]>();
	let cancelFlush: (() => void) | null = null;

	function isBlacklisted(node: Node): boolean {
		let current: Node | null = node;

		while (current != null) {
			if (blacklist.has(current)) {
				return true;
			}

			current = current.parentNode;
		}

		return false;
	}

	function recordRate(node: Node): void {
		const at = now();

		const times = (mutationTimes.get(node) ?? []).filter(
			(t) => at - t < rateWindowMs
		);

		times.push(at);
		mutationTimes.set(node, times);

		if (times.length > rateLimit) {
			blacklist.add(node);
			pending.delete(node);
		}
	}

	function flush(): void {
		cancelFlush = null;
		const nodes = [...pending].filter((node) => !isBlacklisted(node));
		pending.clear();

		if (nodes.length > 0) {
			onFlush(nodes);
		}
	}

	function scheduleFlush(): void {
		if (cancelFlush != null) {
			return;
		} // already scheduled — coalesce

		cancelFlush = scheduleIdle(flush, idleTimeoutMs);
	}

	function notify(node: Node): void {
		recordRate(node);

		if (isBlacklisted(node)) {
			return;
		}

		pending.add(node);
		scheduleFlush();
	}

	function dispose(): void {
		cancelFlush?.();
		cancelFlush = null;
		pending.clear();
	}

	return { notify, isBlacklisted, dispose };
}
