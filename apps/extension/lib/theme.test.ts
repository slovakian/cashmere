import { describe, expect, it } from "vite-plus/test";

import { applyLightThemeToDocument } from "./theme";

describe("theme", () => {
	it("removes the dark class from the document element", () => {
		expect.hasAssertions();
		document.documentElement.classList.add("dark");
		applyLightThemeToDocument();
		expect(document.documentElement.classList.contains("dark")).toBe(false);
	});
});
