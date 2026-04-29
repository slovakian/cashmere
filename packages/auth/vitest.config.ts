import { defineProject } from "vitest/config";

import { sharedTest } from "../../vitest.shared";

export default defineProject({
	test: {
		...sharedTest,
		environment: "node",
		include: ["**/*.{test,spec}.ts"],
	},
});
