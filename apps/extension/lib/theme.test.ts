import { describe, expect, it, vi } from "vite-plus/test";

import { applyThemeToDocument, getResolvedTheme } from "./theme";

describe("theme", () => {
	it("resolves light and dark modes directly", () => {
		expect.hasAssertions();
		expect(getResolvedTheme("light")).toBe("light");
		expect(getResolvedTheme("dark")).toBe("dark");
	});

	it("maps system mode using prefers-color-scheme", () => {
		expect.hasAssertions();

		vi.stubGlobal(
			"matchMedia",
			vi.fn((query: string) => ({
				matches: query.includes("dark"),
				media: query,
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
			})),
		);

		expect(getResolvedTheme("system")).toBe("dark");
		vi.unstubAllGlobals();
	});

	it("toggles the dark class on the document element", () => {
		expect.hasAssertions();
		document.documentElement.classList.remove("dark");
		applyThemeToDocument("dark");
		expect(document.documentElement.classList.contains("dark")).toBe(true);
		applyThemeToDocument("light");
		expect(document.documentElement.classList.contains("dark")).toBe(false);
	});
});
