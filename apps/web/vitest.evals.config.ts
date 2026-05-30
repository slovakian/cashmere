import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineProject } from "vite-plus/test/config";

import { sharedTest } from "@wageslav3/config/vitest.shared";

/**
 * Separate vitest config for opt-in real-LLM evals.
 * Only used by the `test:evals` script; never collected by the normal suite.
 * Files matching *.eval.ts are excluded from the default include glob.
 */
export default defineProject({
	plugins: [tailwindcss(), viteReact()],
	resolve: {
		tsconfigPaths: true,
	},
	test: {
		...sharedTest,
		environment: "jsdom",
		include: ["src/**/*.eval.ts"],
		testTimeout: 60_000,
	},
});
