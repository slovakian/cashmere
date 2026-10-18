import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import * as Output from "alchemy/Output";
import { Stack } from "alchemy/Stack";
import { localState, makeHttpStateStore, State } from "alchemy/State";
import { config } from "dotenv";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as Layer from "effect/Layer";

import {
	alignLegacyInitMigrationName,
	materializeAlchemyMigrationsDir,
} from "./alchemy-migrations";

config({ path: "./.env" });
config({ path: "../../apps/web/.env" });

/** Canonical public host after the WageSav3 rename. */
const CANONICAL_DOMAIN = "wagesav3.procka.org";
const CANONICAL_URL = `https://${CANONICAL_DOMAIN}`;
/** Live Chrome extension still calls this host until a new CWS zip ships. */
const LEGACY_DOMAIN = "wageslav3.procka.org";
const LEGACY_URL = `https://${LEGACY_DOMAIN}`;

/**
 * Published Chrome Web Store extension — do not rotate.
 * Ex: with Firefox: EXTENSION_ALLOWED_ORIGINS=chrome-extension://abc...,moz-extension://uuid...
 */
const PROD_CHROME_EXTENSION_ORIGIN = "chrome-extension://anhkcmapjhiiofpcgglfljphdgppilof";

/**
 * v1 physical names were `{app}-{id}-{stage}` with app `wageslav3`.
 * Pin those names so `alchemy deploy --adopt` takes over existing D1 / Worker
 * instead of provisioning empty replacements. See https://alchemy.run/migrating-from-v1/
 */
function v1PhysicalName(id: string, stage: string) {
	return `wageslav3-${id}-${stage}`;
}

/** Zone that already hosts wageslav3.procka.org. Both product hosts live here. */
const ZONE_NAME = "procka.org";

const STATE_STORE_URL =
	process.env.ALCHEMY_STATE_STORE_URL ?? "https://alchemy-state-store.slovakia.workers.dev";

/**
 * Remote HTTP state when a bearer token is provided (skips Secrets Store
 * bootstrap). GitHub Actions otherwise uses local+adopt: the v1 CI token
 * cannot plan the v2 CloudflareStateStore stack (Unauthorized). Laptops
 * keep Cloudflare.state().
 */
function stackState() {
	const authToken =
		process.env.ALCHEMY_STATE_STORE_TOKEN || process.env.ALCHEMY_STATE_TOKEN || undefined;
	if (authToken) {
		return Layer.effect(
			State,
			Effect.gen(function* () {
				const http = yield* HttpClient.HttpClient;
				return yield* Effect.cached(
					makeHttpStateStore({
						url: STATE_STORE_URL,
						authToken,
						id: "cloudflare-http",
					}).pipe(Effect.provideService(HttpClient.HttpClient, http)),
				);
			}),
		);
	}
	if (process.env.GITHUB_ACTIONS === "true") {
		return localState();
	}
	return Cloudflare.state();
}

function workerDomain(stage: string) {
	if (stage === "prod") {
		return {
			name: CANONICAL_DOMAIN,
			aliases: [LEGACY_DOMAIN],
			zoneName: ZONE_NAME,
		};
	}
	if (stage.startsWith("pr-")) {
		const prNumber = stage.slice("pr-".length);
		return {
			name: `pr-${prNumber}.${CANONICAL_DOMAIN}`,
			aliases: [`pr-${prNumber}.${LEGACY_DOMAIN}`],
			zoneName: ZONE_NAME,
		};
	}
	return undefined;
}

const ALCHEMY_MIGRATIONS_DIR = materializeAlchemyMigrationsDir();

export const Database = Cloudflare.D1.Database(
	"database",
	Effect.gen(function* () {
		const stack = yield* Stack;
		const name = v1PhysicalName("database", stack.stage);
		yield* Effect.promise(() => alignLegacyInitMigrationName(name));
		return {
			name,
			migrations: ALCHEMY_MIGRATIONS_DIR,
		};
	}),
);

export const web = Cloudflare.Website.Vite(
	"web",
	Effect.gen(function* () {
		const stack = yield* Stack;
		const isProd = stack.stage === "prod";
		const isPr = stack.stage.startsWith("pr-");
		const prNumber = isPr ? stack.stage.slice("pr-".length) : undefined;

		const domain = workerDomain(stack.stage);

		const appUrl = isProd
			? CANONICAL_URL
			: isPr && prNumber
				? `https://pr-${prNumber}.${CANONICAL_DOMAIN}`
				: "http://localhost:3000";

		return {
			name: v1PhysicalName("web", stack.stage),
			rootDir: "../../apps/web",
			memo: {
				include: [
					"**/*",
					"../../packages/auth/src/**",
					"../../packages/db/src/**",
					"../../packages/env/src/**",
					"../../packages/env/env.d.ts",
					"../../packages/ppp/src/**",
					"../../packages/schemas/src/**",
					"../../packages/ui/src/**",
				],
				lockfile: true,
			},
			dev: { port: 3000 },
			domain,
			env: {
				DB: Database,
				BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),
				GOOGLE_CLIENT_ID: Config.Redacted("GOOGLE_CLIENT_ID"),
				GOOGLE_CLIENT_SECRET: Config.Redacted("GOOGLE_CLIENT_SECRET"),
				OPENROUTER_API_KEY: Config.Redacted("OPENROUTER_API_KEY"),
				APP_URL: appUrl,
				APP_STAGE: stack.stage,
				EXTENSION_ALLOWED_ORIGINS: isProd
					? PROD_CHROME_EXTENSION_ORIGIN
					: (process.env.EXTENSION_ALLOWED_ORIGINS ?? ""),
			},
		};
	}),
);

export type WebsiteEnv = Cloudflare.InferEnv<typeof web>;

export default Alchemy.Stack(
	"wagesav3",
	{
		providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
		state: stackState(),
	},
	Effect.gen(function* () {
		yield* Database;
		const website = yield* web;

		if (process.env.PULL_REQUEST) {
			yield* GitHub.Comment("preview-comment", {
				owner: "slovakian",
				repository: "wagesav3",
				issueNumber: Number(process.env.PULL_REQUEST),
				body: Output.interpolate`## Preview deployed

Your changes have been deployed to a preview environment:

**Website:** ${website.url}

Built from commit ${process.env.GITHUB_SHA?.slice(0, 7) ?? "unknown"}

---
<sub>This comment updates automatically with each push.</sub>`,
			});
		}

		return {
			url: website.url,
			legacyOrigin: LEGACY_URL,
		};
	}),
);
