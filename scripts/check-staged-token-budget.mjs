#!/usr/bin/env bun
/**
 * Pre-commit guard: reject staged agent-authored files over 5000 tokens.
 * tokens = ceil(bytes / 4). Runs only on staged paths.
 */

import { spawnSync } from "node:child_process";
import { basename } from "node:path";

const MAX_TOKENS = 5000;

/** Paths that are not agent-authored application source — skip the budget. */
const IGNORE_BASENAMES = new Set([
	"bun.lock",
	"bun.lockb",
	"package-lock.json",
	"yarn.lock",
	"pnpm-lock.yaml",
	"Cargo.lock",
	"composer.lock",
	"Gemfile.lock",
	"poetry.lock",
	"uv.lock",
]);

const IGNORE_PATH_PATTERNS = [
	/(^|\/)node_modules\//,
	/(^|\/)\.git\//,
	/(^|\/)dist\//,
	/(^|\/)build\//,
	/(^|\/)coverage\//,
	/(^|\/)\.alchemy\//,
	/(^|\/)\.turbo\//,
	/(^|\/)\.wrangler\//,
	/(^|\/)routeTree\.gen\.ts$/,
	/\.gen\.[^/]+$/,
	/\.generated\.[^/]+$/,
	/(^|\/)_generated\//,
	/(^|\/)__generated__\//,
	/(^|\/)codegen\//,
	/(^|\/)auto-generated\//,
	/(^|\/)packages\/db\/prisma\/migrations\//,
	/(^|\/)packages\/infra\/\.alchemy\//,
	/(^|\/)worker-configuration\.d\.ts$/,
	/(^|\/)next-env\.d\.ts$/,
	/\.d\.ts\.map$/,
	/(^|\/)packages\/ui\/src\/components\//,
];

function shouldIgnore(path) {
	const base = basename(path);

	if (IGNORE_BASENAMES.has(base)) {
		return true;
	}

	return IGNORE_PATH_PATTERNS.some((pattern) => pattern.test(path));
}

function stagedPaths() {
	const result = spawnSync(
		"git",
		["diff", "--cached", "--name-only", "--diff-filter=ACMR"],
		{ encoding: "utf-8" }
	);

	if (result.status !== 0) {
		console.error(result.stderr || "git diff --cached failed");
		process.exit(1);
	}

	return result.stdout
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
}

function stagedBytes(path) {
	const result = spawnSync("git", ["show", `:${path}`], {
		encoding: "buffer",
		maxBuffer: 64 * 1024 * 1024,
	});

	if (result.status !== 0) {
		return null;
	}

	return result.stdout.byteLength;
}

const oversized = [];

for (const path of stagedPaths()) {
	if (shouldIgnore(path)) {
		continue;
	}

	const bytes = stagedBytes(path);

	if (bytes === null) {
		continue;
	}

	const tokens = Math.ceil(bytes / 4);

	if (tokens > MAX_TOKENS) {
		oversized.push({ path, bytes, tokens });
	}
}

if (oversized.length === 0) {
	process.exit(0);
}

console.error(
	`Pre-commit blocked: ${oversized.length} staged file(s) exceed the ${MAX_TOKENS}-token budget (tokens = bytes/4).\n`
);

for (const { path, bytes, tokens } of oversized) {
	console.error(`  ${path}`);
	console.error(
		`    ${bytes} bytes ≈ ${tokens} tokens (limit ${MAX_TOKENS})\n`
	);
}

console.error(`How to fix:
1. Split each oversized file into smaller focused modules (aim well under ${MAX_TOKENS} tokens each).
2. Prefer extracting helpers, types, components, or tests into sibling files rather than deleting logic.
3. Stage the new split files instead of the oversized original.
4. Re-run the commit. This check only inspects staged files and ignores lockfiles/codegen.

Example: a 25k-token route file → route.tsx + -components/*.tsx + -lib/*.ts, each under ${MAX_TOKENS} tokens.`);

process.exit(1);
