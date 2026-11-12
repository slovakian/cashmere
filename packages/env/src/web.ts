import { createEnv } from "@t3-oss/env-core";

export const env = createEnv({
	clientPrefix: "VITE_",
	client: {},
	// SAFETY: Vite injects `import.meta.env` at build time for client-side configuration.
	runtimeEnv: (
		import.meta as ImportMeta & {
			readonly env: Record<string, string | undefined>;
		}
	).env,
	emptyStringAsUndefined: true,
});
