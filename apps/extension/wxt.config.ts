import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

// See https://wxt.dev/api/config.html
export default defineConfig({
	modules: ["@wxt-dev/module-react"],
	manifest: {
		name: "WageSlav3",
		description:
			"Convert prices into work hours. Enter your hourly wage to see what any price costs in time, on every website you visit.",
		permissions: ["storage"],
	},
	vite: () => ({
		plugins: [tailwindcss()],
	}),
});
