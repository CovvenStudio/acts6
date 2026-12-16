// Server-only: the daily reminder job. Tells each person what they have tomorrow
// (serving at a culto, a scheduled visit, a maintenance deadline), in the app and as a push.
import { newId, scoped, type Collections } from "./db";
import { sendPush } from "./push";
import { ticketUrl } from "@/lib/junta-types";

/** Today and tomorrow in the church's time zone (APP_TIMEZONE, Lisbon by default). */
function days(now = new Date()) {
  const timeZone = process.env["APP_TIMEZONE"] || "Europe/Lisbon";
  const fmt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone }); // YYYY-MM-DD
  return { today: fmt(now), tomorrow: fmt(new Date(now.getTime() + 86_400_000)) };
}

interface Reminder {
  key: string;
  userId: string;
  title: string;
  body: string;
  url: string;
}

/** Runs the reminders church by church, each only with its own data. */
export async function sendReminders(all: Collections, now = new Date()) {
  const churches = await all.churches.find({}, { projection: { _id: 1 } }).toArray();
  let found = 0;
  let sent = 0;
  for (const church of churches) {
    const result = await churchReminders(scoped(all, church._id), now);
    found += result.found;
    sent += result.sent;
  }
  return { date: days(now).tomorrow, churches: churches.length, found, sent };
}

async function churchReminders(db: Collections, now: Date) {
  const { tomorrow } = days(now);
  const reminders: Reminder[] = [];

  // Serving at a culto tomorrow (published schedules only).
  const published = await db.schedules
    .find({ month: tomorrow.slice(0, 7), status: "published" }, { projection: { _id: 1 } })
    .toArray();
  const assignments = await db.assignments
    .find({
      date: tomorrow,
      member_id: { $ne: null },
      schedule_id: { $in: published.map((s) => s._id) },
    })
    .toArray();
  const services = await db.services.find().toArray();
  const functions = await db.functions.find().toArray();

  // Visits scheduled for tomorrow.
  const visits = await db.visits.find({ status: "scheduled", date: tomorrow }).toArray();
  const families = await db.families
    .find({ _id: { $in: visits.map((v) => v.family_id) } }, { projection: { name: 1 } })
    .toArray();

  // Eventos avulsos (meetings) tomorrow.
  const meetings = await db.meetings.find({ date: tomorrow }).toArray();

  // Maintenance due tomorrow, for whoever is responsible.
  const due = await db.maintenance
    .find({ due_date: tomorrow, status: { $ne: "Concluído" }, responsible_id: { $ne: null } })
    .toArray();

  const memberIds = [
    ...assignments.map((a) => a.member_id!),
    ...visits.flatMap((v) => v.member_ids),
    ...meetings.flatMap((m) => m.member_ids),
    ...due.map((m) => m.responsible_id!),
  ];
  const members = await db.members
    .find({ _id: { $in: memberIds } }, { projection: { user_id: 1, name: 1 } })
    .toArray();
  const userOf = (memberId: string) => members.find((m) => m._id === memberId)?.user_id ?? null;
  const firstName = (memberId: string) =>
    members.find((m) => m._id === memberId)?.name.split(" ")[0];

  for (const a of assignments) {
    const userId = userOf(a.member_id!);
    if (!userId) continue;
    const service = services.find((s) => s._id === a.service_id);
    const duties = (service?.duties ?? [])
      .filter((d) => a.duties.includes(d.id))
      .map((d) => d.name);
    const role = duties.length
      ? duties.join(" / ")
      : functions.find((f) => f._id === a.function_id)?.name;
    reminders.push({
      key: `assignment:${a._id}:${tomorrow}`,
      userId,
      title: `Amanhã você serve · ${service?.time ?? ""}`.trim(),
      body: `${service?.name ?? "Culto"}${role ? ` — ${role}` : ""}`,
      url: `/escalas?mes=${tomorrow.slice(0, 7)}`,
    });
  }
  for (const v of visits) {
    const family = families.find((f) => f._id === v.family_id)?.name ?? "uma família";
    for (const memberId of v.member_ids) {
      const userId = userOf(memberId);
      if (!userId) continue;
      const partners = v.member_ids
        .filter((id) => id !== memberId)
        .map(firstName)
        .filter(Boolean);
      reminders.push({
        key: `visit:${v._id}:${memberId}:${tomorrow}`,
        userId,
        title: `Visita amanhã${v.time ? ` · ${v.time}` : ""}`,
        body: `${family}${partners.length ? `, com ${partners.join(" e ")}` : ""}${
          v.devotional_id === memberId ? " · você leva o devocional" : ""
        }`,
        url: "/visitacao",
      });
    }
  }
  for (const m of meetings) {
    for (const memberId of m.member_ids) {
      const userId = userOf(memberId);
      if (!userId) continue;
      reminders.push({
        key: `meeting:${m._id}:${memberId}:${tomorrow}`,
        userId,
        title: `Amanhã · ${m.title} · ${m.time}`,
        body:
          m.mode === "online"
            ? "Online — o link está no app."
            : [m.place, m.address].filter(Boolean).join(" · ") || "Presencial",
        url: `/escalas?mes=${tomorrow.slice(0, 7)}`,
      });
    }
  }
  for (const m of due) {
    const userId = userOf(m.responsible_id!);
    if (!userId) continue;
    reminders.push({
      key: `maintenance:${m._id}:${tomorrow}`,
      userId,
      title: "Prazo de chamado amanhã",
      body: m.title,
      url: ticketUrl(m._id),
    });
  }

  let sent = 0;
  for (const r of reminders) {
    // Mark first: if the job runs twice, the second one skips what was sent.
    const fresh = await db.reminders
      .insertOne({ _id: r.key, sent_at: now })
      .then(() => true)
      .catch(() => false);
    if (!fresh) continue;
    await db.notifications.insertOne({
      _id: newId(),
      user_id: r.userId,
      title: r.title,
      message: r.body,
      read: false,
      created_at: now.toISOString(),
      url: r.url,
    });
    await sendPush(db, [r.userId], { title: r.title, body: r.body, url: r.url, tag: r.key });
    sent++;
  }
  return { found: reminders.length, sent };
}
