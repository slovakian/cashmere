import { defineProject } from "vite-plus/test/config";

import { sharedTest } from "@wagesav3/config/vitest.shared";

export default defineProject({
	test: {
		...sharedTest,
		environment: "jsdom",
		include: ["src/**/*.{test,spec}.{ts,tsx}"],
	},
});
