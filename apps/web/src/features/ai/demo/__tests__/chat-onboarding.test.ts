import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	CHAT_ONBOARDING_STORAGE_KEY,
	completeChatOnboarding,
	isChatOnboardingPending,
	readChatOnboarding,
} from "../chat-onboarding";

function fakeLocalStorage() {
	const store = new Map<string, string>();

	return {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => {
			store.set(k, v);
		},
		removeItem: (k: string) => {
			store.delete(k);
		},
	};
}

describe("chat-onboarding", () => {
	let storage: ReturnType<typeof fakeLocalStorage>;

	beforeEach(() => {
		storage = fakeLocalStorage();
		vi.stubGlobal("window", { localStorage: storage });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("defaults to pending when unset", () => {
		expect(readChatOnboarding().status).toBe("pending");
		expect(isChatOnboardingPending()).toBe(true);
	});

	it("persists completed with reason", () => {
		completeChatOnboarding("skip");
		const raw = storage.getItem(CHAT_ONBOARDING_STORAGE_KEY);
		expect(raw).toBeTruthy();
		const parsed = JSON.parse(raw!) as { status: string; reason: string };
		expect(parsed.status).toBe("completed");
		expect(parsed.reason).toBe("skip");
		expect(isChatOnboardingPending()).toBe(false);
	});
});
