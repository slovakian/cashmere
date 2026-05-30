import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineProject } from "vite-plus/test/config";

import { sharedTest } from "@wageslav3/config/vitest.shared";

/**
 * Separate vitest config for opt-in real-LLM evals.
 * Only used by the `test:evals` script; never collected by the normal suite.
 * Files matching *.eval.ts are excluded from the default include glob.
 *
 * The evals make real OpenRouter calls, so they need OPENROUTER_API_KEY in
 * `process.env`. The test runner does NOT load `.env` into `process.env`
 * (Vite only exposes prefixed vars to `import.meta.env`), so we read the
 * relevant keys from `apps/web/.env` here and inject them via `test.env`.
 */
const env = loadEnv("test", process.cwd(), "");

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
		env: {
			OPENROUTER_API_KEY: env.OPENROUTER_API_KEY ?? "",
			APP_URL: env.APP_URL ?? "http://localhost:3000",
			APP_STAGE: env.APP_STAGE ?? "test",
		},
	},
});
