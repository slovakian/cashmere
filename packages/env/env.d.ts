import type { WebsiteEnv } from "@wagesav3/infra/alchemy.run";

// Types for the cloudflare:workers environment, derived from Website.Vite env.
// @see https://alchemy.run/cloudflare/frontend/tanstack-start/

export type CloudflareEnv = WebsiteEnv;

declare global {
	type Env = CloudflareEnv;
}

declare module "cloudflare:workers" {
	namespace Cloudflare {
		export interface Env extends CloudflareEnv {}
	}
}
