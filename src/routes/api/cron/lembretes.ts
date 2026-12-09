import { createFileRoute } from "@tanstack/react-router";

// Daily reminders for serverless hosts, where the in-process scheduler can't run.
// Any cron service can call it once a day: GET with `Authorization: Bearer <CRON_SECRET>`.
export const Route = createFileRoute("/api/cron/lembretes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env["CRON_SECRET"];
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
          return new Response("Unauthorized", { status: 401 });
        const { collections } = await import("@/server/db");
        const { sendReminders } = await import("@/server/reminders");
        const result = await sendReminders(await collections());
        return Response.json(result);
      },
    },
  },
});
