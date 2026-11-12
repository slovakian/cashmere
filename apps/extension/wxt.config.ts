import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

/** Production origin the store zip talks to. Do not rotate the Chrome ID. */
const PRODUCTION_ORIGIN = "https://wagesav3.procka.org";
const WAGESAV3_ORIGIN = process.env.WXT_WAGESAV3_ORIGIN ?? "http://localhost:3000";

const HOST_PATTERNS = [
	...new Set([
		`${PRODUCTION_ORIGIN}/*`,
		`${WAGESAV3_ORIGIN}/*`,
		"http://localhost:3000/*",
		"http://127.0.0.1:3000/*",
	]),
];

export default defineConfig({
	modules: ["@wxt-dev/module-react"],
	manifest: {
		name: "Seneca",
		description:
			"Measure prices in hours of your life. Enter your hourly wage to see what any price costs in time, on every website you visit.",
		permissions: ["storage"],
		host_permissions: HOST_PATTERNS,
	},
	vite: () => ({
		plugins: [tailwindcss()],
	}),
});
