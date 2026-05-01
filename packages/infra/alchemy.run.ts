import alchemy from "alchemy";
import { D1Database, TanStackStart } from "alchemy/cloudflare";
import { GitHubComment } from "alchemy/github";
import { CloudflareStateStore } from "alchemy/state";
import { config } from "dotenv";

config({ path: "./.env" });
config({ path: "../../apps/web/.env" });

const app = await alchemy("wageslav3", {
	stateStore: process.env.NODE_ENV === "production"
    ? (scope) => new CloudflareStateStore(scope)
    : undefined // Uses default FileSystemStateStore
});

const db = await D1Database("database", {
	migrationsDir: "../../packages/db/prisma/migrations",
});

export const web = await TanStackStart("web", {
	cwd: "../../apps/web",
	bindings: {
		DB: db,
		CORS_ORIGIN: alchemy.env.CORS_ORIGIN!,
		BETTER_AUTH_SECRET: alchemy.secret.env.BETTER_AUTH_SECRET!,
		BETTER_AUTH_URL: alchemy.env.BETTER_AUTH_URL!,
	},
	domains: ["wageslav3.procka.org"]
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
