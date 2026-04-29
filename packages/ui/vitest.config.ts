import { defineProject } from "vitest/config";

import { sharedTest } from "../../vitest.shared";

export default defineProject({
	test: {
		...sharedTest,
		environment: "jsdom",
		include: ["src/**/*.{test,spec}.{ts,tsx}"],
	},
});
