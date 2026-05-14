import { defineProject } from "vite-plus/test/config";
import { WxtVitest } from "wxt/testing/vitest-plugin";

import { sharedTest } from "@wageslav3/config/vitest.shared";

export default defineProject(async () => ({
	plugins: await WxtVitest(),
	test: {
		...sharedTest,
		environment: "jsdom",
		include: ["**/*.{test,spec}.{ts,tsx}"],
	},
}));
