import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

const PRODUCTION_ORIGIN = "https://wageslav3.procka.org";
const WAGESLAV_ORIGIN = process.env.WXT_WAGESLAV_ORIGIN ?? "http://localhost:3000";

/** Dedupe — production is always included so store zips work without extra env at config time. */
const HOST_PATTERNS = [
	...new Set([
		`${PRODUCTION_ORIGIN}/*`,
		`${WAGESLAV_ORIGIN}/*`,
		"http://localhost:3000/*",
		"http://127.0.0.1:3000/*",
	]),
];

export default defineConfig({
	modules: ["@wxt-dev/module-react"],
	manifest: {
		name: "WageSlav3",
		description:
			"Convert prices into work hours. Enter your hourly wage to see what any price costs in time, on every website you visit.",
		permissions: ["storage"],
		host_permissions: HOST_PATTERNS,
	},
	vite: () => ({
		plugins: [tailwindcss()],
	}),
});
