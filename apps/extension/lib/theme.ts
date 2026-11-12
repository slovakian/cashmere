import type { ThemeMode } from "./settings";

export function getResolvedTheme(mode: ThemeMode): "light" | "dark" {
	if (mode === "system") {
		return window.matchMedia("(prefers-color-scheme: dark)").matches
			? "dark"
			: "light";
	}

	return mode;
}

/** Applies light/dark CSS variables via the `.dark` class used by `@wagesav3/ui/globals.css`. */
export function applyThemeToDocument(mode: ThemeMode): void {
	const resolved = getResolvedTheme(mode);
	document.documentElement.classList.toggle("dark", resolved === "dark");
}
