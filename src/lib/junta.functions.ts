import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth, requireUser, assertAdmin, withDb } from "./auth-middleware";
import type { Collections } from "@/server/db";
import { generateSchedule, assignmentWarnings } from "./scheduler";
import {
  donationList,
  type AccessRequest,
  type ChurchesView,
  type SystemChurch,
  type SystemUser,
  type Duty,
  type JuntaData,
  type Member,
  type PublicDonations,
  type PublicMeeting,
  type PublicEscala,
  type PublicRoster,
} from "./junta-types";
import { localDate, ticketChanges, ticketUrl, weekDays } from "./junta-types";
import { juntaTemplate } from "./junta-template";

const newId = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
/** Maps Mongo's `_id` to the `id` the app uses. */
function out<T extends { _id: string }>(doc: T): Omit<T, "_id"> & { id: string } {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id };
}
/** Fills fields added after a document was saved, so older data keeps working. */
const withServiceDefaults = <
  T extends {
    week_of_month?: number | null;
    duties?: Duty[];
    fixed_member_id?: string | null;
    skip_dates?: string[];
  },
>(
  s: T,
) => ({
  ...s,
  week_of_month: s.week_of_month ?? null,
  duties: s.duties ?? [],
  fixed_member_id: s.fixed_member_id ?? null,
  skip_dates: s.skip_dates ?? [],
});
const withAssignmentDefaults = <T extends { duties?: string[] }>(a: T) => ({
  ...a,
  duties: a.duties ?? [],
});

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const all = <T extends { _id: string }>(docs: T[]) => docs.map(out);

/** Saves an in-app notification and sends it as a push to the users' devices. */
export async function notify(
  db: Collections,
  userIds: string[],
  title: string,
  message: string,
  url = "/inicio",
) {
  const unique = [...new Set(userIds)];
  if (!unique.length) return;
  await db.notifications.insertMany(
    unique.map((user_id) => ({
      _id: newId(),
      user_id,
      title,
      message,
      read: false,
      created_at: nowIso(),
      url,
    })),
  );
  // Loaded lazily so the browser bundle never references server-only modules.
  const { sendPush } = await import("@/server/push");
  await sendPush(db, unique, { title, body: message, url }).catch((error: unknown) =>
    console.error("push", error),
  );
}
/** Notifications saved before they carried a link: work out the page from the text. */
function guessNotificationUrl(
  n: { title: string; message: string },
  tickets: { _id: string; title: string }[],
): string {
  const { title, message } = n;
  if (title === "Escala publicada") {
    const month = /\d{4}-\d{2}/.exec(message)?.[0];
    return month ? `/escalas?mes=${month}` : "/escalas";
  }
  if (/troca|serve/i.test(title)) return "/escalas";
  if (/visita/i.test(title)) return "/visitacao";
  if (/chamado|mencionou/i.test(title)) {
    // The ticket whose title appears in the message (the longest, if several do).
    const ticket = tickets
      .filter((t) => t.title && message.includes(t.title))
      .sort((a, b) => b.title.length - a.title.length)[0];
    return ticket ? ticketUrl(ticket._id) : "/manutencoes";
  }
  return "";
}
/** The church's admins (db is scoped to the church). */
async function adminIds(db: Collections) {
  const emails = (await db.memberships.find({ role: "admin" }).toArray()).map((m) => m.email);
  return (
    await db.users.find({ email: { $in: emails } }, { projection: { _id: 1 } }).toArray()
  ).map((u) => u._id);
}

// ---- Session ----
/** The signed-in user, with the church the session is in (null if none, or no longer allowed). */
export const getSession = createServerFn({ method: "GET" }).handler(async () => {
  const { currentSession, churchRole, toSessionUser } = await import("@/server/session");
  const { collections } = await import("@/server/db");
  const signed = await currentSession();
  if (!signed) return null;
  const { user, session } = signed;
  const church = session.church_id ?? null;
  const allowed = church && (await churchRole(await collections(), user, church));
  return toSessionUser(user, allowed ? church : null);
});

// ---- Churches: each person sees only the churches they belong to ----
const requestOut = (r: {
  _id: string;
  user_name: string;
  email: string;
  status: AccessRequest["status"];
  created_at: string;
  decided_at: string | null;
}): AccessRequest => ({
  id: r._id,
  user_name: r.user_name,
  email: r.email,
  status: r.status,
  created_at: r.created_at,
  decided_at: r.decided_at,
});

/** Tells the system owners on their devices (their in-app notifications belong to a church). */
async function pushOwners(db: Collections, message: { title: string; body: string; url: string }) {
  const { adminEmails } = await import("@/server/db");
  const { sendPush } = await import("@/server/push");
  const owners = await db.users
    .find({ email: { $in: adminEmails() } }, { projection: { _id: 1 } })
    .toArray();
  await sendPush(
    db,
    owners.map((o) => o._id),
    message,
  ).catch((error: unknown) => console.error("push", error));
}

/** Records a pending access request (one at a time) and tells the owners. */
async function askAccess(db: Collections, user: { _id: string; email: string; name: string }) {
  if (await db.accessRequests.findOne({ user_id: user._id, status: "pending" })) return;
  await db.accessRequests.insertOne({
    _id: newId(),
    user_id: user._id,
    email: user.email.toLowerCase(),
    user_name: user.name,
    status: "pending",
    created_at: nowIso(),
    decided_at: null,
  });
  await pushOwners(db, {
    title: "Pedido de acesso",
    body: `${user.name} (${user.email}) pede acesso para cadastrar a sua igreja.`,
    url: "/admin/aprovacoes",
  });
}

/** The churches this person may open (picker after login). Someone with no church who may not
 * register one asks for access here, automatically, the first time. */
export const listChurches = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }): Promise<ChurchesView> => {
    const { churchesOf } = await import("@/server/session");
    const { isOwner } = await import("@/server/db");
    const { db, user } = context;
    const canCreate = isOwner(user.email) || Boolean(user.approved_at);
    const churches = await churchesOf(db, user);
    const latest = () =>
      db.accessRequests.find({ user_id: user._id }).sort({ created_at: -1 }).limit(1).next();
    let request = await latest();
    if (!churches.length && !canCreate && !request) {
      await askAccess(db, user);
      request = await latest();
    }
    return {
      name: user.name,
      email: user.email,
      churches,
      owner: isOwner(user.email),
      can_create: canCreate,
      request: request ? requestOut(request) : null,
    };
  });

/** The system area (/admin): who is in it, or null when this person is not a system owner. */
export const getSystemAccess = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { isOwner } = await import("@/server/db");
    const { db, user } = context;
    if (!isOwner(user.email)) return null;
    return {
      name: user.name,
      email: user.email,
      photo_url: user.photo_url,
      pending: await db.accessRequests.countDocuments({ status: "pending" }),
    };
  });

async function assertOwner(user: { email: string }) {
  const { isOwner } = await import("@/server/db");
  if (!isOwner(user.email)) throw new Error("Apenas os responsáveis pelo sistema veem isto.");
}

/** System area: every church, with its admins and how many members it has. */
export const listSystemChurches = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }): Promise<SystemChurch[]> => {
    await assertOwner(context.user);
    const { db } = context;
    const [churches, memberships, members] = await Promise.all([
      db.churches.find().sort({ created_at: -1 }).toArray(),
      db.memberships.find({ role: "admin" }).toArray(),
      db.members.find({}, { projection: { church_id: 1, active: 1 } }).toArray(),
    ]);
    const users = await db.users
      .find(
        { email: { $in: [...new Set(memberships.map((m) => m.email))] } },
        { projection: { email: 1, name: 1, photo_url: 1 } },
      )
      .toArray();
    const userOf = new Map(users.map((u) => [u.email.toLowerCase(), u]));
    return churches.map((c) => {
      const mine = members.filter((m) => m.church_id === c._id);
      return {
        id: c._id,
        name: c.name,
        address: c.address,
        created_at: c.created_at,
        needs_setup: Boolean(c.needs_setup),
        admins: memberships
          .filter((m) => m.church_id === c._id)
          .map((m) => ({
            email: m.email,
            name: userOf.get(m.email)?.name ?? "",
            photo_url: userOf.get(m.email)?.photo_url ?? null,
          })),
        members: mine.length,
        active_members: mine.filter((m) => m.active).length,
      };
    });
  });

/** System area: everyone who signed in, their churches and the state of their access. */
export const listSystemUsers = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }): Promise<SystemUser[]> => {
    await assertOwner(context.user);
    const { isOwner } = await import("@/server/db");
    const { db } = context;
    const [users, churches, memberships, members, requests, logins] = await Promise.all([
      db.users.find().sort({ created_at: -1 }).toArray(),
      db.churches.find({}, { projection: { name: 1 } }).toArray(),
      db.memberships.find({ role: "admin" }).toArray(),
      db.members
        .find({ active: true }, { projection: { church_id: 1, user_id: 1, email: 1 } })
        .toArray(),
      db.accessRequests.find().sort({ created_at: 1 }).toArray(),
      db.sessions
        .aggregate<{ _id: string; last: Date }>([
          { $group: { _id: "$user_id", last: { $max: "$created_at" } } },
        ])
        .toArray(),
    ]);
    const churchName = new Map(churches.map((c) => [c._id, c.name]));
    const lastLogin = new Map(logins.map((l) => [l._id, l.last]));
    // The latest request of each person (sorted oldest first, so the last one wins).
    const request = new Map(requests.map((r) => [r.user_id, r.status]));
    return users.map((u) => {
      const email = u.email.toLowerCase();
      const admin = new Set(memberships.filter((m) => m.email === email).map((m) => m.church_id));
      const member = members
        .filter((m) => m.user_id === u._id || m.email === email)
        .map((m) => m.church_id ?? "");
      const ids = [...new Set([...admin, ...member])].filter((id) => churchName.has(id));
      const session = lastLogin.get(u._id);
      // The latest use of the app; before it was recorded, the latest sign-in or session.
      const last =
        u.last_seen_at ?? u.last_login_at ?? (session ? new Date(session).toISOString() : null);
      const asked = request.get(u._id);
      return {
        id: u._id,
        name: u.name,
        email: u.email,
        photo_url: u.photo_url,
        created_at: u.created_at,
        last_seen: last,
        churches: ids.map((id) => ({ id, name: churchName.get(id) ?? "", admin: admin.has(id) })),
        access: isOwner(email)
          ? "owner"
          : u.approved_at
            ? "approved"
            : ids.length
              ? "member"
              : asked === "pending" || asked === "refused"
                ? asked
                : "none",
      };
    });
  });

/** Asks again after a refusal, or asks to register another church. */
export const requestAccess = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await askAccess(context.db, context.user);
    return true;
  });

/** System owners: who asked for access, waiting first, then the latest decisions. */
export const listAccessRequests = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }): Promise<{ pending: AccessRequest[]; decided: AccessRequest[] }> => {
    const { isOwner } = await import("@/server/db");
    if (!isOwner(context.user.email))
      throw new Error("Apenas os responsáveis pelo sistema veem os pedidos.");
    const { db } = context;
    const [pending, decided] = await Promise.all([
      db.accessRequests.find({ status: "pending" }).sort({ created_at: 1 }).toArray(),
      db.accessRequests
        .find({ status: { $ne: "pending" } })
        .sort({ decided_at: -1 })
        .limit(50)
        .toArray(),
    ]);
    return { pending: pending.map(requestOut), decided: decided.map(requestOut) };
  });

/** Approves (the person may register churches) or refuses an access request. System owners only. */
export const decideAccess = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: uuid, approve: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { isOwner } = await import("@/server/db");
    const { sendPush } = await import("@/server/push");
    const { db, user } = context;
    if (!isOwner(user.email)) throw new Error("Apenas os responsáveis pelo sistema podem decidir.");
    const now = nowIso();
    const request = await db.accessRequests.findOneAndUpdate(
      { _id: data.id, status: "pending" },
      { $set: { status: data.approve ? "approved" : "refused", decided_at: now } },
    );
    if (!request) throw new Error("Este pedido já foi decidido.");
    if (data.approve)
      await db.users.updateOne({ _id: request.user_id }, { $set: { approved_at: now } });
    await sendPush(db, [request.user_id], {
      title: data.approve ? "Acesso aprovado" : "Acesso não aprovado",
      body: data.approve
        ? "Já pode cadastrar a sua igreja no Diakon6."
        : "O seu pedido de acesso ao Diakon6 não foi aprovado.",
      url: "/igrejas",
    }).catch((error: unknown) => console.error("push", error));
    return true;
  });

/** Opens one of the person's churches in this session. */
export const enterChurch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { churchRole, setSessionChurch } = await import("@/server/session");
    if (!(await churchRole(context.db, context.user, data.id)))
      throw new Error("Você não pertence a esta igreja.");
    await setSessionChurch(data.id);
    return true;
  });

const churchSchema = z.object({
  name: z.string().trim().min(2, "Escreva o nome da igreja.").max(100),
  address: z.string().trim().min(5, "Escreva a morada da igreja.").max(300),
});

/** Makes a church with its first admin (by login e-mail). */
async function makeChurch(
  db: Collections,
  values: { name: string; address: string },
  admin: { id: string; email: string },
) {
  const id = newId();
  await db.churches.insertOne({
    _id: id,
    name: values.name,
    address: values.address,
    created_by: admin.id,
    created_at: nowIso(),
  });
  await db.memberships.insertOne({
    _id: newId(),
    church_id: id,
    email: admin.email.toLowerCase(),
    role: "admin",
    created_at: nowIso(),
  });
  return id;
}

/** Registers a church: system owners, and people they approved. */
export const createChurch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(churchSchema)
  .handler(async ({ data, context }) => {
    const { setSessionChurch } = await import("@/server/session");
    const { isOwner } = await import("@/server/db");
    const { db, user } = context;
    if (!isOwner(user.email) && !user.approved_at)
      throw new Error("O seu acesso ainda aguarda aprovação.");
    const id = await makeChurch(db, data, { id: user._id, email: user.email });
    await setSessionChurch(id);
    return id;
  });

/** Changes a church's name and address (its admins only). */
export const updateChurch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(churchSchema.extend({ id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { churchRole } = await import("@/server/session");
    const { db, user } = context;
    if ((await churchRole(db, user, data.id)) !== "admin")
      throw new Error("Apenas administradores podem fazer isso.");
    await db.churches.updateOne(
      { _id: data.id },
      { $set: { name: data.name, address: data.address }, $unset: { needs_setup: "" } },
    );
    return true;
  });
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { signOut: endSession } = await import("@/server/session");
  await endSession();
  return true;
});

// ---- Everything the app shows, filtered by what this user may see ----
export const getJunta = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { db, user, admin, church } = context;
    // Link the member record that carries the login e-mail (e.g. e-mail added after first sign-in).
    if (!(await db.members.findOne({ user_id: user._id })))
      await db.members.updateOne(
        { email: user.email, user_id: null },
        { $set: { user_id: user._id } },
      );
    const schedules = await db.schedules
      .find(admin ? {} : { status: "published" })
      .sort({ month: 1 })
      .toArray();
    const [
      members,
      functions,
      services,
      assignments,
      availability,
      maintenance,
      assets,
      notifications,
      swaps,
    ] = await Promise.all([
      db.members.find().sort({ name: 1 }).toArray(),
      db.functions.find().sort({ name: 1 }).toArray(),
      db.services.find().sort({ time: 1 }).toArray(),
      db.assignments
        .find({ schedule_id: { $in: schedules.map((s) => s._id) } })
        .sort({ date: 1 })
        .toArray(),
      db.unavailability.find(admin ? {} : { user_id: user._id }).toArray(),
      db.maintenance.find().sort({ created_at: -1 }).toArray(),
      db.assets.find().sort({ name: 1 }).toArray(),
      db.notifications.find({ user_id: user._id }).sort({ created_at: -1 }).limit(50).toArray(),
      db.swaps.find().sort({ created_at: -1 }).toArray(),
    ]);
    const [families, visits, foods, basketTypes, baskets, foodMoves, foodCategories, meetings] =
      await Promise.all([
        db.families.find().sort({ name: 1 }).toArray(),
        db.visits.find().sort({ week_start: 1 }).toArray(),
        db.foods.find().sort({ name: 1 }).toArray(),
        db.basketTypes.find().sort({ name: 1 }).toArray(),
        // Every basket and stock movement: the stock is what came in minus what went into baskets.
        db.baskets.find().sort({ month: -1, created_at: 1 }).toArray(),
        db.foodMoves.find().sort({ created_at: -1 }).toArray(),
        db.foodCategories.find().sort({ name: 1 }).toArray(),
        db.meetings
          .find({ date: { $gte: `${monthsAgo(3)}-01` } })
          .sort({ date: 1 })
          .toArray(),
      ]);
    const [ministries, volunteers, rosters, rosterViews] = await Promise.all([
      db.ministries.find().sort({ name: 1 }).toArray(),
      db.volunteers.find().sort({ name: 1 }).toArray(),
      db.rosters.find({ date: { $gte: `${monthsAgo(3)}-01` } }).toArray(),
      db.rosterViews.find().sort({ name: 1 }).toArray(),
    ]);
    // Members who signed in with Google show their Google photo.
    const photos = new Map(
      (
        await db.users
          .find(
            { _id: { $in: members.flatMap((m) => (m.user_id ? [m.user_id] : [])) } },
            { projection: { photo_url: 1 } },
          )
          .toArray()
      ).map((u) => [u._id, u.photo_url]),
    );
    // The member record of this account: linked, or matched by the login e-mail.
    const email = user.email.toLowerCase();
    const myMember =
      members.find((m) => m.user_id === user._id) ??
      members.find((m) => m.email?.toLowerCase() === email);
    const { churchesOf } = await import("@/server/session");
    const { collections } = await import("@/server/db");
    const [churchCount, adminEmails] = await Promise.all([
      churchesOf(await collections(), user).then((list) => list.length),
      admin
        ? db.memberships
            .find({ role: "admin" })
            .toArray()
            .then((list) => list.map((m) => m.email))
        : [],
    ]);
    return {
      userId: user._id,
      admin,
      demo: false,
      church: { id: church._id, name: church.name, address: church.address },
      church_count: churchCount,
      admin_emails: adminEmails,
      profile: {
        id: user._id,
        name: user.name,
        email: user.email,
        // An admin may have saved the phone on the member record (Membros) only.
        phone: user.phone || myMember?.phone || "",
        photo_url: user.photo_url,
        created_at: user.created_at,
      },
      members: all(members).map((m) => ({
        ...m,
        level: m.level ?? "oficial",
        photo_url: m.photo_url ?? (m.user_id ? (photos.get(m.user_id) ?? null) : null),
      })),
      functions: all(functions),
      services: all(services).map(withServiceDefaults),
      schedules: all(schedules),
      assignments: all(assignments).map(withAssignmentDefaults),
      availability: all(availability),
      maintenance: all(maintenance),
      assets: all(assets),
      notifications: all(notifications).map((n) => ({
        ...n,
        url: n.url ?? guessNotificationUrl(n, maintenance),
      })),
      swaps: all(swaps),
      families: all(families).map((f) => ({ ...f, members: f.members ?? [] })),
      visits: all(visits).map((v) => ({ ...v, devotional_id: v.devotional_id ?? null })),
      meetings: all(meetings),
      foods: all(foods),
      basket_types: all(basketTypes),
      baskets: all(baskets).map((b) => ({
        ...b,
        type_id: b.type_id ?? null,
        created_at: b.created_at ?? b.updated_at,
      })),
      food_moves: all(foodMoves),
      food_categories: all(foodCategories),
      ministries: all(ministries).map((m) => ({ ...m, roles: m.roles ?? [] })),
      volunteers: all(volunteers),
      rosters: all(rosters),
      // The link secret is only for admins.
      roster_views: admin ? all(rosterViews) : [],
    } satisfies JuntaData;
  });

// ---- Members, functions, services (admin) ----
const memberSchema = z.object({
  id: uuid.optional(),
  name: z.string().min(2),
  email: z.email().nullable(),
  phone: z.string(),
  active: z.boolean(),
  level: z.enum(["oficial", "trainee"]),
  monthly_limit: z.number().int().positive().nullable(),
  function_ids: z.array(uuid),
  linked_member_id: uuid.nullable(),
  link_rule: z.enum(["together", "apart"]).nullable(),
  /** Administers the church (needs the login e-mail). */
  admin: z.boolean().optional(),
});
export const saveMember = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(memberSchema)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, admin, ...values } = data;
    values.email = values.email?.toLowerCase().trim() || null;
    const before = id ? await context.db.members.findOne({ _id: id }) : null;
    const self = context.user.email.toLowerCase();
    if (admin !== undefined) {
      if (admin && !values.email)
        throw new Error("Para ser administrador, o membro precisa de um e-mail.");
      if (!admin && (values.email === self || before?.email === self))
        throw new Error("Você não pode tirar o seu próprio acesso de administrador.");
    }
    if (values.email) {
      const clash = await context.db.members.findOne({
        email: values.email,
        ...(id ? { _id: { $ne: id } } : {}),
      });
      if (clash) throw new Error("Já existe um membro com este e-mail.");
    }
    const linkedUser = values.email
      ? await context.db.users.findOne({ email: values.email })
      : null;
    if (id) {
      const r = await context.db.members.updateOne(
        { _id: id },
        { $set: { ...values, ...(linkedUser ? { user_id: linkedUser._id } : {}) } },
      );
      if (!r.matchedCount) throw new Error("Membro não encontrado.");
    } else {
      await context.db.members.insertOne({
        _id: newId(),
        ...values,
        user_id: linkedUser?._id ?? null,
        photo_url: null,
        created_at: nowIso(),
      });
    }
    if (admin !== undefined) {
      // The admin access follows the login e-mail; a changed e-mail takes it along.
      if (before?.email && before.email !== values.email && before.email !== self)
        await context.db.memberships.deleteOne({ email: before.email });
      if (values.email) {
        if (admin)
          await context.db.memberships.updateOne(
            { email: values.email },
            { $setOnInsert: { _id: newId(), role: "admin", created_at: nowIso() } },
            { upsert: true },
          );
        else await context.db.memberships.deleteOne({ email: values.email });
      }
    }
    return true;
  });

/**
 * Deletes a member for good: their places in the escalas become open, they leave visits, events
 * and tickets, and lose access to this church. The account itself stays (it may be in another
 * church). To keep the history, a member is made inactive instead.
 */
export const deleteMember = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db, user } = context;
    const member = await db.members.findOne({ _id: data.id });
    if (!member) throw new Error("Membro não encontrado.");
    const self = user.email.toLowerCase();
    if (member.user_id === user._id || member.email?.toLowerCase() === self)
      throw new Error("Você não pode excluir a si mesmo.");

    // Everything that points to the member goes first: if it stops midway, it can be tried again.
    await Promise.all([
      db.assignments.updateMany(
        { member_id: member._id },
        { $set: { member_id: null, warning: null, duties: [] } },
      ),
      db.members.updateMany(
        { linked_member_id: member._id },
        { $set: { linked_member_id: null, link_rule: null } },
      ),
      db.services.updateMany({ fixed_member_id: member._id }, { $set: { fixed_member_id: null } }),
      db.maintenance.updateMany({ responsible_id: member._id }, { $set: { responsible_id: null } }),
      db.visits.updateMany({ member_ids: member._id }, { $pull: { member_ids: member._id } }),
      db.visits.updateMany({ devotional_id: member._id }, { $set: { devotional_id: null } }),
      db.meetings.updateMany({ member_ids: member._id }, { $pull: { member_ids: member._id } }),
    ]);
    if (member.user_id) {
      const open = { status: { $in: ["Pendente" as const, "Aguardando aprovação" as const] } };
      await Promise.all([
        db.unavailability.deleteMany({ user_id: member.user_id }),
        db.swaps.deleteMany({ requester_id: member.user_id, ...open }),
        db.swaps.updateMany(
          { volunteer_id: member.user_id, ...open },
          { $set: { volunteer_id: null, status: "Pendente" } },
        ),
      ]);
    }
    // The admin access goes by e-mail: the member's and the one they sign in with.
    const account = member.user_id ? await db.users.findOne({ _id: member.user_id }) : null;
    const emails = [member.email, account?.email].flatMap((e) => (e ? [e.toLowerCase()] : []));
    if (emails.length) await db.memberships.deleteMany({ email: { $in: emails } });
    await db.members.deleteOne({ _id: member._id });
    return true;
  });

const serviceSchema = z
  .object({
    id: uuid.optional(),
    name: z.string().min(2),
    weekday: z.number().int().min(0).max(6).nullable(),
    week_of_month: z.number().int().min(1).max(5).nullable(),
    event_date: day.nullable(),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    demands: z.record(uuid, z.number().int().min(0).max(50)),
    duties: z
      .array(z.object({ id: uuid, name: z.string().trim().min(2).max(80), optional: z.boolean() }))
      .max(10),
    fixed_member_id: uuid.nullable(),
    active: z.boolean(),
  })
  .refine(
    (s) => s.weekday !== null || s.event_date !== null,
    "Informe o dia da semana ou a data do evento.",
  );
export const saveService = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(serviceSchema)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.services.updateOne({ _id: id }, { $set: values });
    else await context.db.services.insertOne({ _id: newId(), ...values, skip_dates: [] });
    return true;
  });

/** Deletes a culto/evento for good, with every escala slot it had. */
export const deleteService = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const ids = (await db.assignments.find({ service_id: data.id }).toArray()).map((a) => a._id);
    if (ids.length) {
      await db.swaps.deleteMany({ assignment_id: { $in: ids } });
      await db.assignments.deleteMany({ _id: { $in: ids } });
    }
    await db.services.deleteOne({ _id: data.id });
    return true;
  });

/** Cancels a culto on one day only: it leaves the calendar and its escala slots that day go away. */
export const skipOccurrence = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ service_id: uuid, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const ids = (
      await db.assignments.find({ service_id: data.service_id, date: data.date }).toArray()
    ).map((a) => a._id);
    if (ids.length) {
      await db.swaps.deleteMany({ assignment_id: { $in: ids } });
      await db.assignments.deleteMany({ _id: { $in: ids } });
    }
    await db.services.updateOne({ _id: data.service_id }, { $addToSet: { skip_dates: data.date } });
    return true;
  });

/** Brings back a day that had been cancelled. */
export const restoreOccurrence = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ service_id: uuid, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.services.updateOne(
      { _id: data.service_id },
      { $pull: { skip_dates: data.date } },
    );
    return true;
  });

export const saveFunction = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid.optional(), name: z.string().min(2) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    if (
      await context.db.functions.findOne({
        name: data.name,
        ...(data.id ? { _id: { $ne: data.id } } : {}),
      })
    )
      throw new Error("Essa função já existe.");
    if (data.id)
      await context.db.functions.updateOne({ _id: data.id }, { $set: { name: data.name } });
    else await context.db.functions.insertOne({ _id: newId(), name: data.name });
    return true;
  });

/** Removes a function from members and cultos. Refused while an escala still uses it. */
export const deleteFunction = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    if (await db.assignments.findOne({ function_id: data.id }))
      throw new Error(
        "Essa função já aparece em escalas. Apague os rascunhos que a usam primeiro.",
      );
    await db.members.updateMany({}, { $pull: { function_ids: data.id } });
    await db.services.updateMany({}, { $unset: { [`demands.${data.id}`]: "" } });
    await db.functions.deleteOne({ _id: data.id });
    return true;
  });

/** Sets up the Junta's usual cultos and events on an empty database. */
export const seedTemplate = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { db } = context;
    if (await db.services.countDocuments()) throw new Error("Já existem cultos cadastrados.");
    const template = juntaTemplate();
    const functionIds = new Map<string, string>();
    for (const f of template.functions) {
      const existing = await db.functions.findOne({ name: f.name });
      if (existing) functionIds.set(f.id, existing._id);
      else {
        await db.functions.insertOne({ _id: f.id, name: f.name });
        functionIds.set(f.id, f.id);
      }
    }
    await db.services.insertMany(
      template.services.map(({ id, demands, ...s }) => ({
        _id: id,
        ...s,
        demands: Object.fromEntries(
          Object.entries(demands).map(([f, n]) => [functionIds.get(f) ?? f, n]),
        ),
      })),
    );
    return true;
  });

// ---- Schedules ----
export const generateMonth = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    if (await db.schedules.findOne({ month: data.month }))
      throw new Error("Este mês já possui escala. Edite a escala existente.");
    const [members, services, unavailable, history] = await Promise.all([
      db.members.find().toArray(),
      db.services.find().toArray(),
      db.unavailability.find().toArray(),
      db.assignments.find({ date: { $lt: `${data.month}-01` } }).toArray(),
    ]);
    const slots = generateSchedule({
      month: data.month,
      members: all(members),
      services: all(services).map(withServiceDefaults),
      unavailable,
      history,
    });
    const scheduleId = newId();
    await db.schedules.insertOne({
      _id: scheduleId,
      month: data.month,
      status: "draft",
      public_enabled: false,
      public_token: newId(),
      created_at: nowIso(),
    });
    try {
      if (slots.length)
        await db.assignments.insertMany(
          slots.map((a) => ({ _id: newId(), ...a, schedule_id: scheduleId })),
        );
    } catch (error) {
      await db.schedules.deleteOne({ _id: scheduleId });
      throw error;
    }
    return { vacancies: slots.filter((a) => !a.member_id).length };
  });

/** Deletes a month's escala (draft or published) with its vagas and swap requests. */
export const deleteSchedule = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const schedule = await db.schedules.findOne({ _id: data.id });
    if (!schedule) throw new Error("Escala não encontrada.");
    const ids = (
      await db.assignments.find({ schedule_id: data.id }, { projection: { _id: 1 } }).toArray()
    ).map((a) => a._id);
    await db.swaps.deleteMany({ assignment_id: { $in: ids } });
    await db.assignments.deleteMany({ schedule_id: data.id });
    await db.schedules.deleteOne({ _id: data.id });
    return true;
  });

/** Empty draft escala for a month, to be filled by hand. */
async function ensureSchedule(db: Collections, month: string) {
  const existing = await db.schedules.findOne({ month });
  if (existing) return existing._id;
  const _id = newId();
  await db.schedules.insertOne({
    _id,
    month,
    status: "draft",
    public_enabled: false,
    public_token: newId(),
    created_at: nowIso(),
  });
  return _id;
}
export const createSchedule = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    if (await context.db.schedules.findOne({ month: data.month }))
      throw new Error("Este mês já tem escala.");
    await ensureSchedule(context.db, data.month);
    return true;
  });

export const unpublishMonth = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const r = await context.db.schedules.updateOne({ _id: data.id }, { $set: { status: "draft" } });
    if (!r.matchedCount) throw new Error("Escala não encontrada.");
    return true;
  });

/** Adds one person (or an open vaga) to a culto on a date; creates the month's draft escala if needed. */
export const addAssignment = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      service_id: uuid,
      date: day,
      function_id: uuid,
      member_id: uuid.nullable(),
      duties: z.array(uuid).max(10),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    if (!(await db.services.findOne({ _id: data.service_id })))
      throw new Error("Culto não encontrado.");
    const scheduleId = await ensureSchedule(db, data.date.slice(0, 7));
    let warnings: string[] = [];
    if (data.member_id) {
      const member = await db.members.findOne({ _id: data.member_id });
      if (!member) throw new Error("Membro não encontrado.");
      const [assignments, availability] = await Promise.all([
        db.assignments.find({ date: { $regex: `^${data.date.slice(0, 7)}` } }).toArray(),
        db.unavailability.find({ date: data.date }).toArray(),
      ]);
      warnings = assignmentWarnings(out(member), data.date, data.function_id, {
        assignments: all(assignments),
        availability,
      });
    }
    const _id = newId();
    await db.assignments.insertOne({
      _id,
      schedule_id: scheduleId,
      service_id: data.service_id,
      date: data.date,
      function_id: data.function_id,
      member_id: data.member_id,
      warning: warnings.join("; ") || null,
      duties: data.member_id ? data.duties : [],
    });
    if (data.duties.length && data.member_id)
      await db.assignments.updateMany(
        {
          schedule_id: scheduleId,
          service_id: data.service_id,
          date: data.date,
          _id: { $ne: _id },
        },
        { $pull: { duties: { $in: data.duties } } },
      );
    return { warnings };
  });

export const removeAssignment = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.swaps.deleteMany({ assignment_id: data.id });
    const r = await context.db.assignments.deleteOne({ _id: data.id });
    if (!r.deletedCount) throw new Error("Vaga não encontrada.");
    return true;
  });

/** Fills one culto on one date automatically, using the same rules as the monthly generation. */
/**
 * Admin: reminds again everyone serving at one culto/evento on one date, in the app and as a
 * push, whenever asked (the daily job only sends once, the day before).
 */
export const remindOccurrence = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ service_id: uuid, date: day }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const service = await db.services.findOne({ _id: data.service_id });
    if (!service) throw new Error("Culto não encontrado.");
    const list = await db.assignments
      .find({ service_id: data.service_id, date: data.date, member_id: { $ne: null } })
      .toArray();
    if (!list.length) throw new Error("Ninguém está escalado neste evento.");
    // A draft escala is not seen by the people yet: reminding would reveal it.
    const drafts = await db.schedules.countDocuments({
      _id: { $in: [...new Set(list.map((a) => a.schedule_id))] },
      status: { $ne: "published" },
    });
    if (drafts) throw new Error("Publique a escala deste mês antes de lembrar as pessoas.");
    const [members, functions] = await Promise.all([
      db.members
        .find(
          { _id: { $in: list.map((a) => a.member_id!) } },
          { projection: { user_id: 1, name: 1 } },
        )
        .toArray(),
      db.functions.find().toArray(),
    ]);

    // "Hoje", "Amanhã" or the date, in the church's time zone.
    const timeZone = process.env["APP_TIMEZONE"] || "Europe/Lisbon";
    const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone });
    const now = new Date();
    const tomorrow = ymd(new Date(now.getTime() + 86_400_000));
    const when =
      data.date === ymd(now)
        ? "hoje"
        : data.date === tomorrow
          ? "amanhã"
          : "em " +
            new Date(`${data.date}T12:00:00Z`).toLocaleDateString("pt-BR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            });
    const title = `Lembrete: você serve ${when} · ${service.time}`;
    const url = `/escalas?mes=${data.date.slice(0, 7)}`;

    let sent = 0;
    const withoutApp: string[] = [];
    for (const member of members) {
      if (!member.user_id) {
        withoutApp.push(member.name);
        continue;
      }
      const roles = list
        .filter((a) => a.member_id === member._id)
        .map((a) => {
          const duties = (service.duties ?? [])
            .filter((d) => a.duties.includes(d.id))
            .map((d) => d.name);
          return duties.length
            ? duties.join(" / ")
            : functions.find((f) => f._id === a.function_id)?.name;
        })
        .filter(Boolean);
      await notify(
        db,
        [member.user_id],
        title,
        `${service.name}${roles.length ? ` — ${roles.join(", ")}` : ""}`,
        url,
      );
      sent++;
    }
    return { sent, without_app: withoutApp };
  });

export const fillOccurrence = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ service_id: uuid, date: day }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const month = data.date.slice(0, 7);
    const service = await db.services.findOne({ _id: data.service_id });
    if (!service) throw new Error("Culto não encontrado.");
    const [members, unavailable, history] = await Promise.all([
      db.members.find().toArray(),
      db.unavailability.find().toArray(),
      db.assignments.find({ date: { $lte: `${month}-31` } }).toArray(),
    ]);
    if (history.some((a) => a.service_id === data.service_id && a.date === data.date))
      throw new Error("Este evento já tem pessoas escaladas.");
    const slots = generateSchedule({
      month,
      members: all(members),
      services: [withServiceDefaults(out(service))],
      unavailable,
      history,
    }).filter((s) => s.date === data.date);
    if (!slots.length)
      throw new Error("Este culto não acontece nesta data ou não precisa de equipe.");
    const scheduleId = await ensureSchedule(db, month);
    await db.assignments.insertMany(
      slots.map((a) => ({ _id: newId(), ...a, schedule_id: scheduleId })),
    );
    return { vacancies: slots.filter((a) => !a.member_id).length };
  });

export const publishMonth = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const schedule = await db.schedules.findOneAndUpdate(
      { _id: data.id, status: "draft" },
      { $set: { status: "published" } },
    );
    if (!schedule) throw new Error("Escala não encontrada ou já publicada.");
    const memberIds = (await db.assignments.distinct("member_id", { schedule_id: data.id })).filter(
      (v): v is string => Boolean(v),
    );
    const users = (
      await db.members.find({ _id: { $in: memberIds }, user_id: { $ne: null } }).toArray()
    ).map((m) => m.user_id as string);
    await notify(
      db,
      users,
      "Escala publicada",
      `A escala de ${schedule.month} já está disponível.`,
      `/escalas?mes=${schedule.month}`,
    );
    return true;
  });

export const changeAssignment = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid,
      member_id: uuid.nullable(),
      confirmed: z.boolean(),
      duties: z.array(uuid).max(10).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const a = await db.assignments.findOne({ _id: data.id });
    if (!a) throw new Error("Vaga não encontrada");
    let warnings: string[] = [];
    if (data.member_id) {
      const member = await db.members.findOne({ _id: data.member_id });
      if (!member) throw new Error("Membro não encontrado");
      const [assignments, availability] = await Promise.all([
        db.assignments.find({ date: { $regex: `^${a.date.slice(0, 7)}` } }).toArray(),
        db.unavailability.find({ date: a.date }).toArray(),
      ]);
      warnings = assignmentWarnings(out(member), a.date, a.function_id, {
        assignments: all(assignments).map(withAssignmentDefaults),
        availability,
        assignmentId: a._id,
      });
    }
    if (warnings.length && !data.confirmed) return { warnings, saved: false };
    await db.assignments.updateOne(
      { _id: data.id },
      {
        $set: {
          member_id: data.member_id,
          warning: warnings.join("; ") || null,
          ...(data.duties ? { duties: data.member_id ? data.duties : [] } : {}),
        },
      },
    );
    // A duty belongs to one person per culto: taking it here removes it from the rest of the team.
    if (data.duties?.length && data.member_id)
      await db.assignments.updateMany(
        { schedule_id: a.schedule_id, service_id: a.service_id, date: a.date, _id: { $ne: a._id } },
        { $pull: { duties: { $in: data.duties } } },
      );
    return { warnings, saved: true };
  });

// ---- Availability ----
export const saveAvailability = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      dates: z.array(day).min(1).max(62),
      reason: z.string().max(200),
      remove: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    if (data.remove)
      await db.unavailability.deleteMany({ user_id: user._id, date: { $in: data.dates } });
    else
      await db.unavailability.bulkWrite(
        data.dates.map((date) => ({
          updateOne: {
            filter: { user_id: user._id, date },
            update: { $set: { reason: data.reason }, $setOnInsert: { _id: newId() } },
            upsert: true,
          },
        })),
      );
    return true;
  });

// ---- Maintenance and assets ----
const priority = z.enum(["Baixa", "Média", "Alta", "Urgente"]);
export const saveMaintenance = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      title: z.string().min(3),
      description: z.string(),
      asset_id: uuid.nullable(),
      priority,
      due_date: day.nullable(),
      recurrence_months: z.number().int().positive().nullable(),
      responsible_id: uuid.nullable().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const { responsible_id = null, ...values } = data;
    const responsible = responsible_id
      ? await db.members.findOne({ _id: responsible_id }, { projection: { user_id: 1 } })
      : null;
    if (responsible_id && !responsible) throw new Error("Responsável não encontrado.");
    const id = newId();
    await db.maintenance.insertOne({
      _id: id,
      ...values,
      status: "Aberto",
      owner_id: user._id,
      responsible_id,
      before_photos: [],
      after_photos: [],
      cost: null,
      created_at: nowIso(),
      completed_at: null,
    });
    await notify(
      db,
      (await adminIds(db)).filter((id) => id !== user._id),
      "Novo chamado de manutenção",
      `${user.name}: ${data.title}`,
      ticketUrl(id),
    );
    if (responsible?.user_id && responsible.user_id !== user._id)
      await notify(
        db,
        [responsible.user_id],
        "Você é responsável por um chamado",
        `${user.name}: ${data.title}`,
        ticketUrl(id),
      );
    return true;
  });

const ticketUpdate = z.object({
  id: uuid,
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  asset_id: uuid.nullable().optional(),
  recurrence_months: z.number().int().positive().nullable().optional(),
  status: z.enum(["Aberto", "Em andamento", "Concluído"]),
  responsible_id: uuid.nullable(),
  cost: z.number().nonnegative().nullable(),
  priority: priority.optional(),
  due_date: day.nullable().optional(),
});
type TicketUpdate = z.infer<typeof ticketUpdate>;

/** Saves an edit to a ticket: history entry, next preventive ticket, notifications. */
async function applyTicketUpdate(
  db: Collections,
  user: { _id: string; name: string },
  { id, ...values }: TicketUpdate,
) {
  const before = await db.maintenance.findOne({ _id: id });
  if (!before) throw new Error("Chamado não encontrado.");
  const completing = values.status === "Concluído" && before.status !== "Concluído";
  const after = {
    title: values.title ?? before.title,
    description: values.description ?? before.description,
    asset_id: values.asset_id !== undefined ? values.asset_id : before.asset_id,
    recurrence_months:
      values.recurrence_months !== undefined ? values.recurrence_months : before.recurrence_months,
    status: values.status,
    responsible_id: values.responsible_id,
    cost: values.cost,
    priority: values.priority ?? before.priority,
    due_date: values.due_date !== undefined ? values.due_date : before.due_date,
  };
  // Names for the history, read once.
  const assetIds = [before.asset_id, after.asset_id].filter((x): x is string => Boolean(x));
  const memberIds = [before.responsible_id, after.responsible_id].filter((x): x is string =>
    Boolean(x),
  );
  const [assets, members] = await Promise.all([
    db.assets.find({ _id: { $in: assetIds } }, { projection: { name: 1 } }).toArray(),
    db.members.find({ _id: { $in: memberIds } }, { projection: { name: 1 } }).toArray(),
  ]);
  const changes = ticketChanges(
    before,
    after,
    (kind, ref) => (kind === "asset" ? assets : members).find((x) => x._id === ref)?.name,
  );
  await db.maintenance.updateOne(
    { _id: id },
    {
      $set: {
        ...after,
        completed_at: completing
          ? nowIso()
          : values.status === "Concluído"
            ? before.completed_at
            : null,
      },
      ...(changes.length ? { $push: { history: { at: nowIso(), by: user.name, changes } } } : {}),
    },
  );
  // Whoever opened the ticket hears it is done.
  if (completing && before.owner_id !== user._id)
    await notify(
      db,
      [before.owner_id],
      "Chamado concluído",
      `${user.name} concluiu: ${after.title}`,
      ticketUrl(id),
    );
  // Preventive maintenance: completing a recurring task schedules the next one.
  if (completing && before.recurrence_months) {
    const base = new Date(`${before.due_date ?? nowIso().slice(0, 10)}T12:00:00`);
    base.setMonth(base.getMonth() + before.recurrence_months);
    await db.maintenance.insertOne({
      ...before,
      ...after,
      _id: newId(),
      history: [],
      status: "Aberto",
      cost: null,
      before_photos: [],
      after_photos: [],
      due_date: base.toISOString().slice(0, 10),
      created_at: nowIso(),
      completed_at: null,
      responsible_id: values.responsible_id,
    });
  }
  if (values.responsible_id && values.responsible_id !== before.responsible_id) {
    const member = await db.members.findOne({ _id: values.responsible_id });
    if (member?.user_id)
      await notify(
        db,
        [member.user_id],
        "Você é responsável por um chamado",
        before.title,
        ticketUrl(id),
      );
  }
  return true;
}

export const updateMaintenance = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(ticketUpdate)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    return applyTicketUpdate(context.db, context.user, data);
  });

/** Quick action: an admin or the ticket's responsible marks it done. */
export const completeMaintenance = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    const { db, user, admin } = context;
    const ticket = await db.maintenance.findOne({ _id: data.id });
    if (!ticket) throw new Error("Chamado não encontrado.");
    if (ticket.status === "Concluído") return true;
    if (!admin) {
      const responsible = ticket.responsible_id
        ? await db.members.findOne({ _id: ticket.responsible_id }, { projection: { user_id: 1 } })
        : null;
      if (responsible?.user_id !== user._id)
        throw new Error("Só o responsável ou um administrador pode concluir este chamado.");
    }
    return applyTicketUpdate(db, user, {
      id: data.id,
      status: "Concluído",
      responsible_id: ticket.responsible_id,
      cost: ticket.cost,
    });
  });

/** Admins, or whoever opened the ticket, may delete it. */
export const deleteMaintenance = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    const { db, user, admin } = context;
    const ticket = await db.maintenance.findOne({ _id: data.id }, { projection: { owner_id: 1 } });
    if (!ticket) throw new Error("Chamado não encontrado.");
    if (!admin && ticket.owner_id !== user._id)
      throw new Error("Só quem abriu o chamado ou um administrador pode excluí-lo.");
    await db.maintenance.deleteOne({ _id: data.id });
    return true;
  });

/** A comment on a ticket. Mentioned members and the responsible are notified. */
export const commentMaintenance = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid,
      text: z.string().trim().min(1).max(2000),
      mentions: z.array(uuid).max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const ticket = await db.maintenance.findOne(
      { _id: data.id },
      { projection: { title: 1, responsible_id: 1 } },
    );
    if (!ticket) throw new Error("Chamado não encontrado.");
    const mentioned = await db.members
      .find({ _id: { $in: data.mentions } }, { projection: { user_id: 1 } })
      .toArray();
    const comment = {
      id: newId(),
      at: nowIso(),
      by: user.name,
      by_user_id: user._id,
      text: data.text,
      mentions: mentioned.map((m) => m._id),
    };
    await db.maintenance.updateOne({ _id: data.id }, { $push: { comments: comment } });

    const preview = data.text.length > 120 ? `${data.text.slice(0, 117)}…` : data.text;
    const message = `${ticket.title}: “${preview}”`;
    const url = ticketUrl(data.id);
    const mentionedUsers = mentioned
      .map((m) => m.user_id)
      .filter((u): u is string => Boolean(u) && u !== user._id);
    await notify(db, mentionedUsers, `${user.name} mencionou você`, message, url);
    if (ticket.responsible_id) {
      const responsible = await db.members.findOne(
        { _id: ticket.responsible_id },
        { projection: { user_id: 1 } },
      );
      const rid = responsible?.user_id;
      if (rid && rid !== user._id && !mentionedUsers.includes(rid))
        await notify(db, [rid], `${user.name} comentou no seu chamado`, message, url);
    }
    return comment;
  });

/** The author edits their comment; people newly mentioned are notified. */
export const editMaintenanceComment = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid,
      commentId: uuid,
      text: z.string().trim().min(1).max(2000),
      mentions: z.array(uuid).max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const ticket = await db.maintenance.findOne(
      { _id: data.id },
      { projection: { title: 1, comments: 1 } },
    );
    const comment = ticket?.comments?.find((c) => c.id === data.commentId);
    if (!ticket || !comment) throw new Error("Comentário não encontrado.");
    if (comment.by_user_id !== user._id)
      throw new Error("Só quem escreveu o comentário pode editá-lo.");
    const mentioned = await db.members
      .find({ _id: { $in: data.mentions } }, { projection: { user_id: 1 } })
      .toArray();
    await db.maintenance.updateOne(
      { _id: data.id, "comments.id": data.commentId },
      {
        $set: {
          "comments.$.text": data.text,
          "comments.$.mentions": mentioned.map((m) => m._id),
          "comments.$.edited_at": nowIso(),
        },
      },
    );
    const added = mentioned
      .filter((m) => !comment.mentions.includes(m._id))
      .map((m) => m.user_id)
      .filter((u): u is string => Boolean(u) && u !== user._id);
    const preview = data.text.length > 120 ? `${data.text.slice(0, 117)}…` : data.text;
    await notify(
      db,
      added,
      `${user.name} mencionou você`,
      `${ticket.title}: “${preview}”`,
      ticketUrl(data.id),
    );
    return true;
  });

/** The author, or an admin, deletes a comment. */
export const deleteMaintenanceComment = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, commentId: uuid }))
  .handler(async ({ data, context }) => {
    const { db, user, admin } = context;
    const ticket = await db.maintenance.findOne({ _id: data.id }, { projection: { comments: 1 } });
    const comment = ticket?.comments?.find((c) => c.id === data.commentId);
    if (!comment) throw new Error("Comentário não encontrado.");
    if (!admin && comment.by_user_id !== user._id)
      throw new Error("Só quem escreveu o comentário ou um administrador pode excluí-lo.");
    await db.maintenance.updateOne(
      { _id: data.id },
      { $pull: { comments: { id: data.commentId } } },
    );
    return true;
  });

export const saveAsset = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      name: z.string().min(2),
      location: z.string().min(2),
      category: z.string(),
      notes: z.string(),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.assets.updateOne({ _id: id }, { $set: values });
    else await context.db.assets.insertOne({ _id: newId(), ...values, photo_url: null });
    return true;
  });

// ---- Profile and notifications ----
export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ name: z.string().min(2), phone: z.string() }))
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    await db.users.updateOne({ _id: user._id }, { $set: data });
    // Same values on the member record, found by account or by the login e-mail.
    const email = user.email.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await db.members.updateOne(
      { $or: [{ user_id: user._id }, { email: { $regex: `^${email}$`, $options: "i" } }] },
      { $set: data },
    );
    return true;
  });
export const readNotifications = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    await context.db.notifications.updateMany(
      { user_id: context.user._id, read: false },
      { $set: { read: true } },
    );
    return true;
  });

// ---- Swaps: request → someone volunteers → admin approves ----
async function myMember(db: Collections, userId: string): Promise<Member | null> {
  const m = await db.members.findOne({ user_id: userId });
  return m ? out(m) : null;
}
export const requestSwap = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ assignment_id: uuid, reason: z.string().max(300) }))
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const member = await myMember(db, user._id);
    const a = await db.assignments.findOne({ _id: data.assignment_id });
    if (!a || !member || a.member_id !== member.id)
      throw new Error("Você só pode pedir troca das suas escalas.");
    if (!(await db.schedules.findOne({ _id: a.schedule_id, status: "published" })))
      throw new Error("A escala ainda não foi publicada.");
    if (
      await db.swaps.findOne({
        assignment_id: a._id,
        status: { $in: ["Pendente", "Aguardando aprovação"] },
      })
    )
      throw new Error("Já existe um pedido de troca para esta escala.");
    await db.swaps.insertOne({
      _id: newId(),
      assignment_id: a._id,
      requester_id: user._id,
      volunteer_id: null,
      reason: data.reason,
      status: "Pendente",
      created_at: nowIso(),
    });
    const others = (
      await db.members
        .find({ active: true, user_id: { $nin: [null, user._id] }, function_ids: a.function_id })
        .toArray()
    ).map((m) => m.user_id as string);
    await notify(
      db,
      others,
      "Pedido de troca de escala",
      `${user.name} precisa de alguém para ${a.date.split("-").reverse().join("/")}.`,
      "/escalas",
    );
    return true;
  });

export const volunteerSwap = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const swap = await db.swaps.findOne({ _id: data.id, status: "Pendente" });
    if (!swap) throw new Error("Pedido não está mais disponível.");
    if (swap.requester_id === user._id)
      throw new Error("Você não pode assumir a sua própria troca.");
    const member = await myMember(db, user._id);
    const a = await db.assignments.findOne({ _id: swap.assignment_id });
    if (!member || !a || !member.function_ids.includes(a.function_id))
      throw new Error("Você não está habilitado para esta função.");
    await db.swaps.updateOne(
      { _id: swap._id },
      { $set: { volunteer_id: user._id, status: "Aguardando aprovação" } },
    );
    await notify(
      db,
      [swap.requester_id, ...(await adminIds(db))],
      "Troca aguardando aprovação",
      `${user.name} se ofereceu para assumir a escala.`,
      "/escalas",
    );
    return true;
  });

export const resolveSwap = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, approve: z.boolean() }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const swap = await db.swaps.findOne({
      _id: data.id,
      status: { $in: ["Pendente", "Aguardando aprovação"] },
    });
    if (!swap) throw new Error("Pedido não encontrado.");
    if (data.approve) {
      if (!swap.volunteer_id) throw new Error("Ninguém se ofereceu ainda.");
      const volunteer = await db.members.findOne({ user_id: swap.volunteer_id });
      if (!volunteer) throw new Error("Voluntário não é membro.");
      await db.assignments.updateOne(
        { _id: swap.assignment_id },
        { $set: { member_id: volunteer._id, warning: null } },
      );
    }
    await db.swaps.updateOne(
      { _id: swap._id },
      { $set: { status: data.approve ? "Aprovada" : "Recusada" } },
    );
    await notify(
      db,
      [swap.requester_id, ...(swap.volunteer_id ? [swap.volunteer_id] : [])],
      data.approve ? "Troca aprovada" : "Troca recusada",
      data.approve ? "A escala foi atualizada." : "A escala original foi mantida.",
      "/escalas",
    );
    return true;
  });

// ---- Famílias (shared by Visitação and Assistências) ----
const familySchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(2),
  members: z.array(z.string().trim().min(1).max(80)).max(30),
  address: z.string().trim(),
  phone: z.string(),
  notes: z.string().max(500),
});
export const saveFamily = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(familySchema)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.families.updateOne({ _id: id }, { $set: values });
    else await context.db.families.insertOne({ _id: newId(), ...values, created_at: nowIso() });
    return true;
  });

/** Deletes a family with its visits and baskets (their food goes back to the stock). */
export const deleteFamily = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.visits.deleteMany({ family_id: data.id });
    await context.db.baskets.deleteMany({ family_id: data.id });
    await context.db.families.deleteOne({ _id: data.id });
    return true;
  });

async function userIdsOf(db: Collections, memberIds: string[]) {
  const members = await db.members.find({ _id: { $in: memberIds } }).toArray();
  return members.flatMap((m) => (m.user_id ? [m.user_id] : []));
}

/** Plans a visit: which week and which diáconos. It starts as Pendente. */
export const saveVisit = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      family_id: uuid,
      week_start: day,
      member_ids: z.array(uuid).min(1, "Escolha pelo menos um diácono."),
      devotional_id: uuid,
      notes: z.string().max(500),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    if (!data.member_ids.includes(data.devotional_id))
      throw new Error("Quem leva o devocional tem de ser um dos diáconos da visita.");
    const family = await db.families.findOne({ _id: data.family_id });
    if (!family) throw new Error("Família não encontrada.");
    const { id, ...values } = data;
    const message = `Visita à família ${family.name}. Combine o dia e agende no app.`;
    const devotional = `Visita à família ${family.name}: você leva o devocional. Combine o dia e agende no app.`;
    if (id) {
      const before = await db.visits.findOne({ _id: id });
      if (!before) throw new Error("Visita não encontrada.");
      await db.visits.updateOne({ _id: id }, { $set: values });
      const added = values.member_ids.filter((m) => !before.member_ids.includes(m));
      const newDevotional = before.devotional_id !== values.devotional_id;
      await notify(
        db,
        await userIdsOf(
          db,
          added.filter((m) => m !== values.devotional_id),
        ),
        "Nova visita para você",
        message,
        "/visitacao",
      );
      if (newDevotional)
        await notify(
          db,
          await userIdsOf(db, [values.devotional_id]),
          added.includes(values.devotional_id) ? "Nova visita para você" : "Você leva o devocional",
          devotional,
          "/visitacao",
        );
    } else {
      await db.visits.insertOne({
        _id: newId(),
        ...values,
        status: "pending",
        date: null,
        time: null,
        created_at: nowIso(),
      });
      await notify(
        db,
        await userIdsOf(
          db,
          values.member_ids.filter((m) => m !== values.devotional_id),
        ),
        "Nova visita para você",
        message,
        "/visitacao",
      );
      await notify(
        db,
        await userIdsOf(db, [values.devotional_id]),
        "Nova visita para você",
        devotional,
        "/visitacao",
      );
    }
    return true;
  });

/** Only an admin or one of the diáconos of the visit may schedule it or mark it done. */
async function visitFor(
  context: { db: Collections; user: { _id: string }; admin: boolean },
  id: string,
) {
  const visit = await context.db.visits.findOne({ _id: id });
  if (!visit) throw new Error("Visita não encontrada.");
  if (!context.admin) {
    const me = await context.db.members.findOne({ user_id: context.user._id });
    if (!me || !visit.member_ids.includes(me._id))
      throw new Error("Só os diáconos desta visita podem alterá-la.");
  }
  return visit;
}

export const scheduleVisit = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, date: day, time: z.string().regex(/^\d{2}:\d{2}$/) }))
  .handler(async ({ data, context }) => {
    await visitFor(context, data.id);
    await context.db.visits.updateOne(
      { _id: data.id },
      { $set: { status: "scheduled", date: data.date, time: data.time } },
    );
    return true;
  });

export const setVisitStatus = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, status: z.enum(["pending", "done", "scheduled"]) }))
  .handler(async ({ data, context }) => {
    const visit = await visitFor(context, data.id);
    if (data.status === "scheduled" && !visit.date) throw new Error("Defina o dia da visita.");
    await context.db.visits.updateOne(
      { _id: data.id },
      {
        $set:
          data.status === "pending"
            ? { status: "pending", date: null, time: null }
            : { status: data.status },
      },
    );
    return true;
  });

/**
 * "Relembrar visita": notifies the diáconos of a visit. Pending: asks them to agree the day
 * with the family and schedule it. Scheduled: reminds them of the day and time.
 */
export const remindVisit = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    const visit = await visitFor(context, data.id);
    const { db } = context;
    const family = (await db.families.findOne({ _id: visit.family_id }))?.name ?? "uma família";
    const users = (await userIdsOf(db, visit.member_ids)).filter((u) => u !== context.user._id);
    if (!users.length)
      throw new Error("Nenhum outro diácono desta visita entrou no app para receber o aviso.");
    const devotional = visit.devotional_id
      ? (await db.members.findOne({ _id: visit.devotional_id }))?.name.trim().split(" ")[0]
      : undefined;
    const extra = devotional ? ` Devocional: ${devotional}.` : "";
    const when = (date: string) =>
      new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
    if (visit.status === "pending")
      await notify(
        db,
        users,
        "Confirme a visita",
        `Visita à família ${family} na semana de ${when(visit.week_start)}. Combine o dia com a família e agende no app.${extra}`,
        "/visitacao",
      );
    else
      await notify(
        db,
        users,
        "Lembrete de visita",
        `Visita à família ${family}${visit.date ? ` — ${when(visit.date)}` : ""}${visit.time ? ` às ${visit.time}` : ""}.${extra}`,
        "/visitacao",
      );
    return users.length;
  });

export const deleteVisit = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.visits.deleteOne({ _id: data.id });
    return true;
  });

// ---- Eventos avulsos (reuniões) on the Escalas calendar ----
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const meetingSchema = z
  .object({
    id: uuid.optional(),
    title: z.string().trim().min(2, "Dê um título ao evento.").max(80),
    date: day,
    time: hhmm,
    end_time: hhmm.nullable(),
    member_ids: z.array(uuid).min(1, "Escolha quem deve estar presente."),
    mode: z.enum(["presencial", "online"]),
    place: z.string().trim().max(120),
    address: z.string().trim().max(200),
    link: z.string().trim().max(500),
    notes: z.string().trim().max(1000),
  })
  .refine((m) => m.mode !== "online" || /^https?:\/\//.test(m.link), {
    message: "Cole o link da reunião (começa por https://).",
  });

function meetingText(m: { date: string; time: string; mode: string; place: string; link: string }) {
  const day = new Date(`${m.date}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return `${day} às ${m.time}${m.mode === "online" ? " · online" : m.place ? ` · ${m.place}` : ""}`;
}

/** Creates or changes an evento avulso; those who should be there are told. */
export const saveMeeting = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(meetingSchema)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const { id, ...values } = data;
    const url = `/escalas?mes=${values.date.slice(0, 7)}`;
    if (!id) {
      await db.meetings.insertOne({ _id: newId(), ...values, created_at: nowIso() });
      await notify(
        db,
        await userIdsOf(db, values.member_ids),
        values.title,
        meetingText(values),
        url,
      );
      return true;
    }
    const before = await db.meetings.findOne({ _id: id });
    if (!before) throw new Error("Evento não encontrado.");
    await db.meetings.updateOne({ _id: id }, { $set: values });
    const added = values.member_ids.filter((m) => !before.member_ids.includes(m));
    const kept = values.member_ids.filter((m) => before.member_ids.includes(m));
    const moved =
      before.date !== values.date ||
      before.time !== values.time ||
      before.mode !== values.mode ||
      before.place !== values.place ||
      before.link !== values.link;
    await notify(db, await userIdsOf(db, added), values.title, meetingText(values), url);
    if (moved)
      await notify(
        db,
        await userIdsOf(db, kept),
        `Evento alterado: ${values.title}`,
        meetingText(values),
        url,
      );
    return true;
  });

/** The public link of an event (made on first use): anyone with it sees the details. */
export const getMeetingLink = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    const meeting = await context.db.meetings.findOne({ _id: data.id });
    if (!meeting) throw new Error("Evento não encontrado.");
    if (meeting.share_token) return meeting.share_token;
    const token = linkToken();
    await context.db.meetings.updateOne({ _id: data.id }, { $set: { share_token: token } });
    return token;
  });

/** An event behind a public link, without who comes. No sign-in needed. */
export const getPublicMeeting = createServerFn({ method: "GET" })
  .middleware([withDb])
  .validator(z.object({ token: z.string().min(16).max(64) }))
  .handler(async ({ data, context }): Promise<PublicMeeting | null> => {
    // Token lookup across churches; the token itself is the secret.
    const m = await context.db.meetings.findOne({ share_token: data.token });
    if (!m) return null;
    return {
      title: m.title,
      date: m.date,
      time: m.time,
      end_time: m.end_time,
      mode: m.mode,
      place: m.place,
      address: m.address,
      link: m.link,
      notes: m.notes,
    };
  });

export const deleteMeeting = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const meeting = await db.meetings.findOne({ _id: data.id });
    if (!meeting) return true;
    await db.meetings.deleteOne({ _id: data.id });
    if (meeting.date >= localDate())
      await notify(
        db,
        await userIdsOf(db, meeting.member_ids),
        `Evento cancelado: ${meeting.title}`,
        meetingText(meeting),
        `/escalas?mes=${meeting.date.slice(0, 7)}`,
      );
    return true;
  });

// ---- Assistências ----
function monthsAgo(n: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
const month = z.string().regex(/^\d{4}-\d{2}$/);

export const saveFood = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      name: z.string().trim().min(2).max(60),
      unit: z.string().trim().min(1).max(20),
      icon: z.string().max(16),
      category: z.string().trim().min(1, "Escolha o tipo do alimento.").max(64),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.foods.updateOne({ _id: id }, { $set: values });
    else await context.db.foods.insertOne({ _id: newId(), ...values, created_at: nowIso() });
    return true;
  });

/** Deletes a food and takes it out of every basket type. */
/** A category of food the Junta adds to the built-in ones (or renames). */
export const saveFoodCategory = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  // The id comes from the app, so a new category can be picked right away in the food form.
  .validator(z.object({ id: uuid, name: z.string().trim().min(2).max(40) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.foodCategories.updateOne(
      { _id: data.id },
      { $set: { name: data.name }, $setOnInsert: { created_at: nowIso() } },
      { upsert: true },
    );
    return true;
  });

/** Deletes a created category; its foods go back to the built-in kind of their icon. */
export const deleteFoodCategory = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.foods.updateMany({ category: data.id }, { $set: { category: "" } });
    await context.db.foodCategories.deleteOne({ _id: data.id });
    return true;
  });

export const deleteFood = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.basketTypes.updateMany({}, { $pull: { items: { food_id: data.id } } });
    await context.db.baskets.updateMany({}, { $unset: { [`filled.${data.id}`]: "" } });
    await context.db.foodMoves.deleteMany({ food_id: data.id });
    await context.db.foods.deleteOne({ _id: data.id });
    return true;
  });

export const saveBasketType = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      name: z.string().trim().min(2).max(60),
      description: z.string().max(300),
      items: z
        .array(z.object({ food_id: uuid, quantity: z.number().positive().max(1000) }))
        .min(1, "Adicione pelo menos um alimento."),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.basketTypes.updateOne({ _id: id }, { $set: values });
    else await context.db.basketTypes.insertOne({ _id: newId(), ...values, created_at: nowIso() });
    return true;
  });

/** Deletes a basket type; baskets of that type are left without one. */
export const deleteBasketType = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.baskets.updateMany({ type_id: data.id }, { $set: { type_id: null } });
    await context.db.basketTypes.deleteOne({ _id: data.id });
    return true;
  });

/** What is on the shelf for a food: received minus what is in baskets (one basket left out). */
async function stockOf(db: Collections, foodId: string, exceptBasket?: string) {
  const [moves, baskets] = await Promise.all([
    db.foodMoves.find({ food_id: foodId }, { projection: { quantity: 1 } }).toArray(),
    db.baskets
      .find(
        {
          [`filled.${foodId}`]: { $gt: 0 },
          ...(exceptBasket ? { _id: { $ne: exceptBasket } } : {}),
        },
        { projection: { filled: 1 } },
      )
      .toArray(),
  ]);
  const total =
    moves.reduce((n, m) => n + m.quantity, 0) -
    baskets.reduce((n, b) => n + (b.filled[foodId] ?? 0), 0);
  return Math.round(total * 1000) / 1000;
}
const amountText = (n: number, unit: string) =>
  `${n.toLocaleString("pt-PT", { maximumFractionDigits: 2 })} ${unit}`;

/** Creates or changes a basket: which family, which type, for which month. */
export const saveBasket = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid.optional(), family_id: uuid, type_id: uuid, month }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    if (!(await db.families.findOne({ _id: data.family_id })))
      throw new Error("Família não encontrada.");
    const type = await db.basketTypes.findOne({ _id: data.type_id });
    if (!type) throw new Error("Tipo de cabaz não encontrado.");
    const { id, ...values } = data;
    if (id) {
      const before = await db.baskets.findOne({ _id: id });
      if (!before) throw new Error("Cabaz não encontrado.");
      // Food that the new type does not take goes back to the stock.
      const keep = new Set(type.items.map((i) => i.food_id));
      const filled = Object.fromEntries(
        Object.entries(before.filled).filter(([food]) => keep.has(food)),
      );
      await db.baskets.updateOne(
        { _id: id },
        { $set: { ...values, filled, updated_at: nowIso() } },
      );
      return id;
    }
    const _id = newId();
    await db.baskets.insertOne({
      _id,
      ...values,
      filled: {},
      delivered_at: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
    return _id;
  });

/** Deletes a basket; whatever was in it goes back to the stock. */
export const deleteBasket = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.baskets.deleteOne({ _id: data.id });
    return true;
  });

async function basketAndType(db: Collections, id: string) {
  const basket = await db.baskets.findOne({ _id: id });
  if (!basket) throw new Error("Cabaz não encontrado.");
  if (basket.delivered_at) throw new Error("Este cabaz já foi entregue.");
  const type = basket.type_id ? await db.basketTypes.findOne({ _id: basket.type_id }) : null;
  if (!type) throw new Error("Escolha o tipo deste cabaz primeiro.");
  return { basket, type };
}

/** Any member may put food in a basket (taken from the stock) or take it out (back to it). */
export const setBasketItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, food_id: uuid, quantity: z.number().min(0).max(1000) }))
  .handler(async ({ data, context }) => {
    const { db } = context;
    const { basket, type } = await basketAndType(db, data.id);
    const item = type.items.find((i) => i.food_id === data.food_id);
    if (!item) throw new Error("Este alimento não faz parte do cabaz.");
    const quantity = Math.min(item.quantity, data.quantity);
    // Taking food out is always fine; putting more in needs it on the shelf.
    const available =
      quantity <= (basket.filled[data.food_id] ?? 0)
        ? Infinity
        : await stockOf(db, data.food_id, data.id);
    if (quantity > available) {
      const food = await db.foods.findOne({ _id: data.food_id });
      throw new Error(
        available > 0
          ? `Só há ${amountText(available, food?.unit ?? "")} de ${food?.name ?? "este alimento"} em estoque.`
          : `${food?.name ?? "Este alimento"} está sem estoque.`,
      );
    }
    await db.baskets.updateOne(
      { _id: data.id },
      { $set: { [`filled.${data.food_id}`]: quantity, updated_at: nowIso() } },
    );
    return true;
  });

/** Fills a basket with what the stock has (as much as there is of each food), or empties it. */
export const fillBasket = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, full: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { db } = context;
    const { type } = await basketAndType(db, data.id);
    const filled: Record<string, number> = {};
    if (data.full)
      for (const item of type.items) {
        const n = Math.min(item.quantity, Math.max(0, await stockOf(db, item.food_id, data.id)));
        if (n > 0) filled[item.food_id] = n;
      }
    await db.baskets.updateOne({ _id: data.id }, { $set: { filled, updated_at: nowIso() } });
    const short = type.items.filter((i) => (filled[i.food_id] ?? 0) < i.quantity).length;
    return { short };
  });

export const setBasketDelivered = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, delivered: z.boolean() }))
  .handler(async ({ data, context }) => {
    await context.db.baskets.updateOne(
      { _id: data.id },
      { $set: { delivered_at: data.delivered ? nowIso() : null, updated_at: nowIso() } },
    );
    return true;
  });

// ---- Estoque de alimentos ----
/** Sets how much of a food is on the shelf (any member: whoever receives or counts it). */
export const adjustStock = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      food_id: uuid,
      counted: z.number().min(0).max(100000),
      note: z.string().trim().max(200),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const diff = Math.round((data.counted - (await stockOf(db, data.food_id))) * 1000) / 1000;
    if (!diff) return true;
    await db.foodMoves.insertOne({
      _id: newId(),
      food_id: data.food_id,
      quantity: diff,
      kind: "adjust",
      note: data.note,
      date: nowIso().slice(0, 10),
      by: user.name,
      created_at: nowIso(),
    });
    return true;
  });

// ---- Ministérios ----
export const saveMinistry = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      name: z.string().trim().min(2).max(60),
      description: z.string().max(300),
      slots: z.number().int().min(1).max(20),
      roles: z.array(z.string().trim().min(1).max(40)).max(20),
      weekday: z.number().int().min(0).max(6).nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.ministries.updateOne({ _id: id }, { $set: values });
    else await context.db.ministries.insertOne({ _id: newId(), ...values, created_at: nowIso() });
    return true;
  });

/** Deletes a ministry, its rosters, and takes it out of everyone's ministries. */
export const deleteMinistry = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.rosters.deleteMany({ ministry_id: data.id });
    await context.db.volunteers.updateMany({}, { $pull: { ministry_ids: data.id } });
    await context.db.ministries.deleteOne({ _id: data.id });
    return true;
  });

export const saveVolunteer = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      name: z.string().trim().min(2).max(80),
      phone: z.string(),
      ministry_ids: z.array(uuid),
      active: z.boolean(),
      notes: z.string().max(300),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) await context.db.volunteers.updateOne({ _id: id }, { $set: values });
    else await context.db.volunteers.insertOne({ _id: newId(), ...values, created_at: nowIso() });
    return true;
  });

/** Deletes a person and takes them out of every roster. */
export const deleteVolunteer = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const rosters = await context.db.rosters
      .find({ slots: { $elemMatch: { $elemMatch: { $eq: data.id } } } })
      .toArray();
    for (const r of rosters)
      await context.db.rosters.updateOne(
        { _id: r._id },
        { $set: { slots: r.slots.map((s) => s.filter((id) => id !== data.id)) } },
      );
    await context.db.volunteers.deleteOne({ _id: data.id });
    return true;
  });

const rosterSchema = z.object({
  ministry_id: uuid,
  date: day,
  slots: z.array(z.array(uuid).max(4)).max(20),
});
/** Saves the roster of several ministry days at once (one slot edit, or a whole month). */
export const saveRosters = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ rosters: z.array(rosterSchema).max(200) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    for (const r of data.rosters)
      await context.db.rosters.updateOne(
        { ministry_id: r.ministry_id, date: r.date },
        { $set: { slots: r.slots, updated_at: nowIso() }, $setOnInsert: { _id: newId() } },
        { upsert: true },
      );
    return true;
  });

/** "Qualquer dia" ministries: the day the team agreed on for a week (null = a combinar). */
export const confirmRosterDay = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ ministry_id: uuid, week: day, confirmed_date: day.nullable() }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const ministry = await db.ministries.findOne({ _id: data.ministry_id });
    if (!ministry) throw new Error("Ministério não encontrado.");
    if (data.confirmed_date && !weekDays(data.week).includes(data.confirmed_date))
      throw new Error("Escolha um dia dessa semana.");
    const slots = Array.from({ length: ministry.roles.length || ministry.slots }, () => []);
    await db.rosters.updateOne(
      { ministry_id: data.ministry_id, date: data.week },
      {
        $set: { confirmed_date: data.confirmed_date, updated_at: nowIso() },
        $setOnInsert: { _id: newId(), slots },
      },
      { upsert: true },
    );
    return true;
  });

// ---- Ministérios: combined views and their public links ----
/** A long random id: it is the secret part of the public link. */
function linkToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export const saveRosterView = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: z.string().min(16).max(64).optional(),
      name: z.string().trim().min(2).max(60),
      ministry_ids: z.array(uuid).min(1, "Escolha pelo menos um ministério."),
      kind: z.enum(["custom", "ministry"]),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { id, ...values } = data;
    if (id) {
      await context.db.rosterViews.updateOne({ _id: id }, { $set: values });
      return id;
    }
    const token = linkToken();
    await context.db.rosterViews.insertOne({ _id: token, ...values, created_at: nowIso() });
    return token;
  });

/** Deletes a view; its public link stops working. */
export const deleteRosterView = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: z.string().min(16).max(64) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db.rosterViews.deleteOne({ _id: data.id });
    return true;
  });

/** The public link of the main escala (created on first use; the month goes in `?mes=`). */
export const getEscalaLink = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const found = await context.db.rosterViews.findOne({ kind: "escala" });
    if (found) return found._id;
    const token = linkToken();
    await context.db.rosterViews.insertOne({
      _id: token,
      name: "Escala da Junta Diaconal",
      ministry_ids: [],
      kind: "escala",
      created_at: nowIso(),
    });
    return token;
  });

/** Turns the main escala's public link off (a new one is made next time). */
export const resetEscalaLink = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    await context.db.rosterViews.deleteMany({ kind: "escala" });
    return true;
  });

/** A published month of the main escala, names only (first and second name, no contacts). */
async function publicEscala(db: Collections, month: string): Promise<PublicEscala | null> {
  const schedule = await db.schedules.findOne({ month, status: "published" });
  if (!schedule) return null;
  const [assignments, services, functions] = await Promise.all([
    db.assignments.find({ schedule_id: schedule._id }).toArray(),
    db.services.find({ active: true }).toArray(),
    db.functions.find().toArray(),
  ]);
  const memberIds = [...new Set(assignments.flatMap((a) => (a.member_id ? [a.member_id] : [])))];
  const members = await db.members
    .find({ _id: { $in: memberIds } }, { projection: { name: 1, level: 1 } })
    .toArray();
  return {
    members: members.map((m) => ({
      id: m._id,
      user_id: null,
      name: m.name.trim().split(/\s+/).slice(0, 2).join(" "),
      email: null,
      phone: "",
      photo_url: null,
      active: true,
      level: m.level,
      monthly_limit: null,
      function_ids: [],
      linked_member_id: null,
      link_rule: null,
      created_at: "",
    })),
    functions: functions.map((f) => ({ id: f._id, name: f.name })),
    services: services.map((s) => ({ ...withServiceDefaults(out(s)), fixed_member_id: null })),
    schedules: [{ ...out(schedule), public_token: "" }],
    assignments: assignments.map((a) => ({ ...out(a), warning: null, duties: a.duties ?? [] })),
  };
}

/** The roster behind a public link, for one month. No sign-in needed. */
export const getPublicRoster = createServerFn({ method: "GET" })
  .middleware([withDb])
  .validator(z.object({ token: z.string().min(16).max(64), month }))
  .handler(async ({ data, context }): Promise<PublicRoster | null> => {
    const { scoped } = await import("@/server/db");
    const view = await context.db.rosterViews.findOne({ _id: data.token });
    if (!view?.church_id) return null;
    // From here on, only the data of the church that made the link.
    const db = scoped(context.db, view.church_id);
    if (view.kind === "escala")
      return {
        name: view.name,
        month: data.month,
        ministries: [],
        rosters: [],
        volunteers: [],
        escala: await publicEscala(db, data.month),
      };
    const ministries = (await db.ministries.find({ _id: { $in: view.ministry_ids } }).toArray())
      .map((m) => ({ ...out(m), roles: m.roles ?? [] }))
      .sort((a, b) => view.ministry_ids.indexOf(a.id) - view.ministry_ids.indexOf(b.id));
    const rosters = (
      await db.rosters
        .find({ ministry_id: { $in: view.ministry_ids }, date: { $regex: `^${data.month}-` } })
        .toArray()
    ).map(out);
    const ids = [...new Set(rosters.flatMap((r) => r.slots.flat()))];
    const volunteers = (
      await db.volunteers.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray()
    ).map((v) => ({ id: v._id, name: v.name }));
    return { name: view.name, month: data.month, ministries, rosters, volunteers };
  });

// ---- Estoque: the public list of foods to donate ----
/** The public link of the donation list (created on first use; always shows today's list). */
export const getDonationLink = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const found = await context.db.publicLinks.findOne({ kind: "donations" });
    if (found) return found._id;
    const token = linkToken();
    await context.db.publicLinks.insertOne({ _id: token, kind: "donations", created_at: nowIso() });
    return token;
  });

/** Turns the donation link off (a new one is made next time). */
export const resetDonationLink = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    await context.db.publicLinks.deleteMany({ kind: "donations" });
    return true;
  });

/** The foods missing this month, for anyone with the link: names and amounts only. */
export const getPublicDonations = createServerFn({ method: "GET" })
  .middleware([withDb])
  .validator(z.object({ token: z.string().min(16).max(64) }))
  .handler(async ({ data, context }): Promise<PublicDonations | null> => {
    const { scoped } = await import("@/server/db");
    const link = await context.db.publicLinks.findOne({ _id: data.token, kind: "donations" });
    if (!link?.church_id) return null;
    // Only the foods of the church that made the link.
    const db = scoped(context.db, link.church_id);
    const current = monthsAgo(0);
    // Every basket, of any month, counts: the stock is what came in minus what they took.
    const [foods, basketTypes, baskets, foodMoves, foodCategories] = await Promise.all([
      db.foods.find().sort({ name: 1 }).toArray(),
      db.basketTypes.find().toArray(),
      db.baskets.find().toArray(),
      db.foodMoves.find().toArray(),
      db.foodCategories.find().toArray(),
    ]);
    return {
      month: current,
      items: donationList(
        {
          foods: foods.map(out),
          basket_types: basketTypes.map(out),
          baskets: baskets.map((b) => ({ ...out(b), type_id: b.type_id ?? null })),
          food_moves: foodMoves.map(out),
          food_categories: foodCategories.map(out),
        },
        current,
      ),
    };
  });

// ---- Link previews ----
/** The app's public address (APP_URL), for the full URLs link previews need. */
export const getSiteUrl = createServerFn({ method: "GET" }).handler(() =>
  (process.env["APP_URL"] ?? "").replace(/\/+$/, ""),
);

// ---- Push notifications ----
/** The public key devices need to subscribe; null when push is not set up on the server. */
export const getPushKey = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async () => {
    const { pushPublicKey } = await import("@/server/push");
    return pushPublicKey();
  });

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      endpoint: z.string().url().max(2000),
      keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
    }),
  )
  .handler(async ({ data, context }) => {
    const { endpointId } = await import("@/server/push");
    await context.db.pushSubscriptions.updateOne(
      { _id: endpointId(data.endpoint) },
      {
        $set: { user_id: context.user._id, endpoint: data.endpoint, keys: data.keys },
        $setOnInsert: { created_at: nowIso() },
      },
      { upsert: true },
    );
    return true;
  });

export const deletePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ endpoint: z.string().max(2000) }))
  .handler(async ({ data, context }) => {
    const { endpointId } = await import("@/server/push");
    await context.db.pushSubscriptions.deleteOne({
      _id: endpointId(data.endpoint),
      user_id: context.user._id,
    });
    return true;
  });

/** Sends a test notification to the signed-in user's devices. */
export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { sendPush } = await import("@/server/push");
    const devices = await context.db.pushSubscriptions.countDocuments({
      user_id: context.user._id,
    });
    await sendPush(context.db, [context.user._id], {
      title: "Notificações ativadas",
      body: "É assim que o Diakon6 vai avisar você das suas escalas e chamados.",
      url: "/perfil",
    });
    return devices;
  });
