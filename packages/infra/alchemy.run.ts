import alchemy from "alchemy";
import { D1Database, TanStackStart, Worker } from "alchemy/cloudflare";
import { GitHubComment } from "alchemy/github";
import { CloudflareStateStore, FileSystemStateStore } from "alchemy/state";
import { config } from "dotenv";

config({ path: "./.env" });
config({ path: "../../apps/web/.env" });

const prodDomain = "wageslav3.procka.org";
const prodUrl = `https://${prodDomain}`;
const prNumber = process.env.PULL_REQUEST;
const prDomain = prNumber ? `pr-${prNumber}.${prodDomain}` : undefined;
const prUrl = prDomain ? `https://${prDomain}` : undefined;
/** Published Chrome Web Store extension — stable in prod. */
// Ex: with Firefox extension id:
//  EXTENSION_ALLOWED_ORIGINS=chrome-extension://abc...,moz-extension://uuid...
const PROD_CHROME_EXTENSION_ORIGIN = "chrome-extension://anhkcmapjhiiofpcgglfljphdgppilof";

const app = await alchemy("wageslav3", {
	stateStore: (scope) =>
		scope.stage === "prod" || scope.stage.startsWith("pr-")
			? new CloudflareStateStore(scope)
			: new FileSystemStateStore(scope),
	password: process.env.ALCHEMY_PASSWORD!,
});

const db = await D1Database("database", {
	migrationsDir: "../../packages/db/prisma/migrations",
	adopt: true,
});

export const web = await TanStackStart("web", {
	cwd: "../../apps/web",
	build: "bun run build",
	dev: "bun run dev",
	bindings: {
		DB: db,
		BETTER_AUTH_SECRET: alchemy.secret.env.BETTER_AUTH_SECRET!,
		GOOGLE_CLIENT_ID: alchemy.secret.env.GOOGLE_CLIENT_ID!,
		GOOGLE_CLIENT_SECRET: alchemy.secret.env.GOOGLE_CLIENT_SECRET!,
		OPENROUTER_API_KEY: alchemy.secret.env.OPENROUTER_API_KEY!,
		APP_URL:
			app.stage === "prod"
				? prodUrl
				: app.stage.startsWith("pr-")
					? (prUrl ?? Worker.DevUrl)
					: "http://localhost:3000",
		APP_STAGE: app.stage,
		EXTENSION_ALLOWED_ORIGINS:
			app.stage === "prod"
				? PROD_CHROME_EXTENSION_ORIGIN
				: (process.env.EXTENSION_ALLOWED_ORIGINS ?? ""),
	},
	domains:
		app.stage === "prod"
			? [prodDomain]
			: app.stage.startsWith("pr-") && prDomain
				? [prDomain]
				: undefined,
});

console.log(`Web    -> ${web.url}`);

if (process.env.PULL_REQUEST) {
	await GitHubComment("preview-comment", {
		owner: "slovakian",
		repository: "WageSlav3",
		issueNumber: Number(process.env.PULL_REQUEST),
		body: `## 🚀 Preview Deployed

Your changes have been deployed to a preview environment:

**🌐 Website:** ${web.url}

Built from commit ${process.env.GITHUB_SHA?.slice(0, 7)}

---
<sub>🤖 This comment updates automatically with each push.</sub>`,
	});
}

await app.finalize();
