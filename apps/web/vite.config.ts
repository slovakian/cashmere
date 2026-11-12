import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { redact } from "@tanstack/redact/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
	server: {
		port: 3000,
	},
	resolve: {
		tsconfigPaths: true,
	},
	// Bundle server deps so Vite can redirect their React imports to Redact
	// (required for TanStack Start + Redact).
	ssr: {
		noExternal: true,
	},
	plugins: [
		devtools(),
		tailwindcss(),
		tanstackStart({
			prerender: {
				enabled: true,
				// Emit `privacy-policy.html` so Cloudflare assets serve `/privacy-policy` without a
				// trailing-slash redirect.
				autoSubfolderIndex: false,
				autoStaticPathsDiscovery: false,
				crawlLinks: false,
			},
			pages: [{ path: "/privacy-policy" }],
		}),
		viteReact(),
		// Redact replaces the React runtime via Vite aliases; keep app imports as `react` /
		// `react-dom`. Portal stays enabled for Radix/shadcn overlays; Activity / Fragment refs
		// are unused in this app.
		redact({
			features: {
				activity: false,
				fragmentRefs: false,
			},
		}),
		// Alchemy injects the Cloudflare plugin for dev/build, but Start's prerender step boots a
		// separate `vite preview` from this file (with TSS_PRERENDERING set), which needs it to
		// render the built worker in workerd.
		process.env.TSS_PRERENDERING === "true"
			? cloudflare({ compatibilityFlags: ["nodejs_compat"] })
			: null,
	],
});
