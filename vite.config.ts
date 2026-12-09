// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Own Node.js server (MongoDB + Google login), not Cloudflare Workers.
// On Vercel (which sets VERCEL=1 while building) it becomes Vercel Functions.
// Declared apart because the config's types list only some nitro options; the rest pass through.
const nitro = {
  preset: process.env["VERCEL"] ? "vercel" : "node-server",
  // Daily reminders (escalas, visitas, prazos) at 18:00 UTC; Vercel sends CRON_SECRET.
  vercel: { config: { crons: [{ path: "/api/cron/lembretes", schedule: "0 18 * * *" }] } },
};

export default defineConfig({
  nitro,
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
