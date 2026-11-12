import ultraciteFmt from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import vitest from "ultracite/oxlint/vitest";
import { defineConfig } from "vite-plus";

const projectIgnores = [
	"**/.agents/**",
	"**/.claude/**",
	"**/.cursor/**",
	"**/.zed/**",
	"**/.vscode/**",
	"**/.nx/**",
	"**/dev-dist/**",
	"**/src-tauri/**",
	"**/routeTree.gen.ts",
	"bts.jsonc",
	"**/wrangler.jsonc",
	"**/.source/**",
	"**/convex/_generated/**",
	"apps/extension/lib/**/*.test.ts",
	"apps/extension/wxt.config.ts",
	"apps/extension/vitest.config.ts",
	// shadcn-managed UI primitives — do not hand-lint; use the shadcn CLI
	"packages/ui/**",
	// design docs
	"docs/**",
];

const fmtIgnorePatterns = [
	...(ultraciteFmt.ignorePatterns ?? []),
	...projectIgnores,
];

const lintIgnorePatterns = [...(core.ignorePatterns ?? []), ...projectIgnores];

const TEST_GLOBS = [
	"**/*.{test,spec}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}",
	"**/__tests__/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}",
	"**/*.eval.ts",
	"**/test-*.ts",
];

/** Soften vitest preset overrides in-place — separate overrides don't win against them. */
const VITEST_WAVE1_WARN = [
	"prefer-strict-equal",
	"prefer-to-be-truthy",
	"prefer-to-be-falsy",
	"require-top-level-describe",
	"prefer-import-in-mock",
	"prefer-describe-function-title",
	"prefer-called-once",
	"prefer-called-exactly-once-with",
	"max-expects",
	"prefer-to-be",
	"prefer-hooks-on-top",
	"prefer-hooks-in-order",
	"padding-around-test-blocks",
	"padding-around-after-all-blocks",
] as const;

const vitestWave1 = {
	...vitest,
	overrides: (vitest.overrides ?? []).map((override) => ({
		...override,
		rules: {
			...override.rules,
			...Object.fromEntries(
				VITEST_WAVE1_WARN.map((rule) => [`vitest/${rule}`, "warn"])
			),
		},
	})),
};

export default defineConfig({
	staged: {
		"*": "vp check --fix",
	},
	fmt: {
		...ultraciteFmt,
		useTabs: true,
		singleQuote: false,
		sortImports: {
			...(typeof ultraciteFmt.sortImports === "object"
				? ultraciteFmt.sortImports
				: {}),
			internalPattern: ["~/", "@wagesav3/"],
		},
		sortTailwindcss: {
			...(typeof ultraciteFmt.sortTailwindcss === "object"
				? ultraciteFmt.sortTailwindcss
				: {}),
			functions: ["clsx", "cva", "cn", "tw", "twMerge", "twJoin", "tv"],
		},
		ignorePatterns: fmtIgnorePatterns,
	},
	lint: {
		// anti-slop last: it turns off core rules that fight it; later configs win
		extends: [core, react, tanstack, vitestWave1, antiSlop],
		ignorePatterns: lintIgnorePatterns,
		settings: {
			react: {
				version: "19.0",
			},
		},
		options: {
			typeAware: true,
			// Full typecheck via tsgolint is useful but noisy during first adoption;
			// keep typeAware rules, leave project `check-types` for tsc.
			typeCheck: false,
		},
		rules: {
			"func-style": "off",
			"label-has-associated-control": "off",
			"jsx-props-no-spreading": "off",
			"react-in-jsx-scope": "off",
			"sort-imports": "off",
			"sort-keys": "off",
			"react/self-closing-comp": [
				"error",
				{
					component: true,
					html: false,
				},
			],

			// First-wave migration: keep anti-slop strict; soften ultracite noise
			// that needs broad refactors without autofix. Tracked as lint debt.
			eqeqeq: ["error", "always", { null: "ignore" }],
			"no-eq-null": "off",
			"require-unicode-regexp": "off",
			"prefer-named-capture-group": "off",
			"no-inline-comments": "off",
			"no-use-before-define": [
				"error",
				{ functions: false, classes: false, variables: false },
			],
			"no-void": "off",
			"no-plusplus": "off",
			"no-nested-ternary": "warn",
			"require-await": "warn",
			"prefer-destructuring": "off",
			"no-empty-function": "warn",
			"import/consistent-type-specifier-style": "warn",
			"typescript/strict-boolean-expressions": "off",
			"typescript/no-non-null-assertion": "warn",
			"typescript/consistent-return": "warn",
			"typescript/strict-void-return": "warn",
			"typescript/method-signature-style": "warn",
			"typescript/no-import-type-side-effects": "warn",
			"typescript/only-throw-error": "warn",
			"typescript/no-unnecessary-type-conversion": "warn",
			"unicorn/prefer-number-coercion": "warn",
			"unicorn/no-array-sort": "warn",
			"unicorn/catch-error-name": "warn",
			"react/no-unescaped-entities": "warn",
			"jsx-a11y/prefer-tag-over-role": "warn",
			// Vitest style nits — warn during adoption (preset may re-enable; override below)
			"vitest/prefer-strict-equal": "warn",
			"vitest/prefer-to-be-truthy": "warn",
			"vitest/prefer-to-be-falsy": "warn",
			"vitest/require-top-level-describe": "warn",
			"vitest/prefer-import-in-mock": "warn",
			"vitest/prefer-describe-function-title": "warn",
			"vitest/prefer-called-once": "warn",
			"vitest/max-expects": "warn",
			"vitest/prefer-called-exactly-once-with": "warn",

			// Type-aware noise: keep visible, don't block first adoption PR
			"typescript/no-unsafe-type-assertion": "warn",
			"typescript/no-unsafe-assignment": "warn",
			"typescript/no-unsafe-member-access": "warn",
			"typescript/no-unsafe-call": "warn",
			"typescript/no-unsafe-argument": "warn",
			"typescript/no-unsafe-return": "warn",
			"typescript/no-misused-promises": "warn",
			"typescript/prefer-nullish-coalescing": "warn",
			"typescript/no-deprecated": "warn",
			"typescript/use-unknown-in-catch-callback-variable": "warn",
			"typescript/no-confusing-void-expression": "warn",

			// Framework / style leftovers
			"react/hooks": "warn",
			"react/set-state-in-effect": "warn",
			"react/todo": "warn",
			"react/jsx-handler-names": "warn",
			"react/exhaustive-effect-dependencies": "warn",
			"import/first": "warn",
			"eslint/no-unused-vars": "warn",
			"eslint/no-useless-return": "warn",
			"eslint/func-names": "warn",
			"eslint/complexity": "warn",
			"unicorn/import-style": "warn",
			"unicorn/prefer-response-static-json": "warn",
			"unicorn/prefer-code-point": "warn",
			"promise/prefer-await-to-callbacks": "warn",
			"promise/always-return": "warn",
			"oxc/no-barrel-file": "warn",
			"jsx-a11y/control-has-associated-label": "warn",

			// Anti-slop: keep assertions/safety strict; soften deep refactors to warn for wave 1
			"anti-slop/no-runtime-typeof": "warn",
			"anti-slop/no-shape-in-symbol-names": "warn",
			"anti-slop/no-known-value-widening": "warn",
			"anti-slop/no-unsafe-dictionary-type": "warn",
			"anti-slop/no-unknown-parameters": "warn",
			"anti-slop/no-unknown-returns": "warn",
			"anti-slop/no-conditional-empty-object-spread": "warn",
			"anti-slop/no-array-filter-map": "warn",
			"anti-slop/no-object-parameters": "warn",
		},
		overrides: [
			{
				files: TEST_GLOBS,
				rules: {
					"anti-slop/no-module-mocking": "off",
					"anti-slop/no-unknown-parameters": "off",
					"anti-slop/no-unknown-returns": "off",
					"anti-slop/no-runtime-typeof": "off",
					"anti-slop/require-safety-comment-for-type-assertion": "off",
					"anti-slop/no-chained-type-assertions": "off",
					"anti-slop/no-known-value-widening": "off",
					"anti-slop/no-unsafe-dictionary-type": "off",
					"anti-slop/no-widen-then-assert": "off",
					"typescript/no-unsafe-assignment": "off",
					"typescript/no-unsafe-call": "off",
					"typescript/no-unsafe-member-access": "off",
					"typescript/no-unsafe-argument": "off",
					"typescript/no-unsafe-return": "off",
					"typescript/no-unsafe-type-assertion": "off",
					"typescript/no-confusing-void-expression": "off",
					"vitest/prefer-strict-equal": "warn",
					"vitest/prefer-to-be-truthy": "warn",
					"vitest/prefer-to-be-falsy": "warn",
					"vitest/require-top-level-describe": "warn",
					"import/first": "warn",
				},
			},
			{
				files: ["apps/extension/entrypoints/popup/App.tsx"],
				rules: {
					"unicorn/filename-case": "off",
				},
			},
			{
				files: ["scripts/**", "vite.config.ts"],
				rules: {
					"typescript/no-unsafe-assignment": "off",
					"typescript/no-unsafe-call": "off",
					"typescript/no-unsafe-member-access": "off",
					"typescript/no-unsafe-argument": "off",
					"typescript/no-unsafe-return": "off",
					"typescript/no-unsafe-type-assertion": "off",
					"typescript/prefer-nullish-coalescing": "off",
					"anti-slop/require-safety-comment-for-type-assertion": "off",
					"anti-slop/no-object-parameters": "off",
					"anti-slop/no-unknown-parameters": "off",
					"anti-slop/no-unknown-returns": "off",
					"anti-slop/no-runtime-typeof": "off",
				},
			},
		],
	},
});
