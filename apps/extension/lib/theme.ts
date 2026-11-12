/** Keeps the popup on the shared light theme (no `.dark` class toggling). */
export function applyLightThemeToDocument(): void {
	document.documentElement.classList.remove("dark");
}
