import type { OnboardingReason, OnboardingStatus } from "./types";

export const CHAT_ONBOARDING_STORAGE_KEY = "wagesav3.ai.chatOnboarding";

export interface StoredChatOnboarding {
	status: OnboardingStatus;
	completedAt?: string;
	reason?: OnboardingReason;
}

export function readChatOnboarding(): StoredChatOnboarding {
	if (typeof window === "undefined") {
		return { status: "pending" };
	}

	try {
		const raw = window.localStorage.getItem(CHAT_ONBOARDING_STORAGE_KEY);

		if (!raw) {
			return { status: "pending" };
		}

		// SAFETY: `status` is narrowed to known literals before return.
		const parsed = JSON.parse(raw) as StoredChatOnboarding;

		if (parsed.status === "completed" || parsed.status === "pending") {
			return parsed;
		}
	} catch {
		window.localStorage.removeItem(CHAT_ONBOARDING_STORAGE_KEY);
	}

	return { status: "pending" };
}

export function isChatOnboardingPending(): boolean {
	return readChatOnboarding().status === "pending";
}

export function completeChatOnboarding(reason: OnboardingReason): void {
	if (typeof window === "undefined") {
		return;
	}

	const payload: StoredChatOnboarding = {
		status: "completed",
		completedAt: new Date().toISOString(),
		reason,
	};

	window.localStorage.setItem(
		CHAT_ONBOARDING_STORAGE_KEY,
		JSON.stringify(payload)
	);
}
