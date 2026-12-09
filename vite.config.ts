import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

// A plain Node.js server (`bun run start`) that runs on any host. Building with
// NITRO_PRESET (or on Vercel, which sets VERCEL=1) targets that platform instead.
const preset = process.env["NITRO_PRESET"] || (process.env["VERCEL"] ? "vercel" : "node-server");

export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // Our SSR error wrapper (src/server.ts) is the server entry.
      server: { entry: "server" },
      // Server-only code never reaches the browser bundle.
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
    }),
    command === "build" &&
      nitro({
        preset,
        // Starts the daily reminders when the server boots (src/server/scheduler.ts).
        plugins: ["./src/server/plugins/reminders.ts"],
        // Only read by the Vercel preset: there the Node process doesn't stay up, so
        // Vercel Cron calls the reminders endpoint (18:00 UTC). Elsewhere src/server.ts runs them.
        vercel: { config: { crons: [{ path: "/api/cron/lembretes", schedule: "0 18 * * *" }] } },
      } as Parameters<typeof nitro>[0]),
    viteReact(),
  ],
  css: { transformer: "lightningcss" },
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
  },
  server: { host: "::", port: 8080 },
}));
