// Server-only: runs the daily reminders inside the Node process, so they work on any
// host that keeps the server running (VPS, Docker, Railway, Fly, Render...). Serverless
// hosts freeze the process between requests: there a cron calls /api/cron/lembretes instead.
// Both can be on at once: each reminder is recorded and sent only once.

const CHECK_EVERY = 10 * 60_000;

function localNow(now: Date) {
  const timeZone = process.env["APP_TIMEZONE"] || "Europe/Lisbon";
  const day = now.toLocaleDateString("en-CA", { timeZone }); // YYYY-MM-DD
  const hour = Number(now.toLocaleString("en-GB", { timeZone, hour: "2-digit", hour12: false }));
  return { day, hour: hour % 24 };
}

let started = false;

export function startReminderScheduler() {
  if (started || typeof setInterval !== "function") return;
  started = true;
  if (process.env["VERCEL"] || process.env["REMINDERS_SCHEDULER"] === "off") return;
  if (!process.env["MONGODB_URI"]) return; // demo only: nothing to remind

  const sendAt = Number(process.env["REMINDER_HOUR"] ?? 18);
  let doneFor = "";
  let running = false;

  const check = async () => {
    const { day, hour } = localNow(new Date());
    if (running || doneFor === day || hour < sendAt) return;
    running = true;
    try {
      const { collections } = await import("./db");
      const { sendReminders } = await import("./reminders");
      const result = await sendReminders(await collections());
      doneFor = day;
      console.log(`[lembretes] ${result.date}: ${result.sent} enviados`);
    } catch (error) {
      console.error("[lembretes] falhou, tento de novo em 10 min", error);
    } finally {
      running = false;
    }
  };

  setTimeout(check, 30_000).unref?.();
  setInterval(check, CHECK_EVERY).unref?.();
}
