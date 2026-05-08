// For Cloudflare Workers, env is accessed via cloudflare:workers module
// Types are defined in env.d.ts based on your alchemy.run.ts bindings
import { env as cloudflareEnv } from "cloudflare:workers";

import type { web } from "@wageslav3/infra/alchemy.run";

export const env = cloudflareEnv as typeof web.Env;
