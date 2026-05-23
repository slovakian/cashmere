import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineProject } from "vite-plus/test/config";

import { sharedTest } from "@wageslav3/config/vitest.shared";

export default defineProject({
	plugins: [tailwindcss(), viteReact()],
	resolve: {
		tsconfigPaths: true,
	},
	test: {
		...sharedTest,
		environment: "jsdom",
		include: ["src/**/*.{test,spec}.{ts,tsx}"],
	},
});
