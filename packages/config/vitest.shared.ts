/** Defaults for each workspace project (root vitest.config does not apply these to projects). */
export const sharedTest = {
	exclude: [
		"**/node_modules/**",
		"**/dist/**",
		"**/.turbo/**",
		"**/.output/**",
	],
};
