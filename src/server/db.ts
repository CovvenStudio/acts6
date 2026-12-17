// Server-only: MongoDB connection and collections. Never import from browser code.
import { MongoClient, type Db, type Collection, type Document } from "mongodb";
import type {
  Election,
  Member,
  ServiceFunction,
  Service,
  Schedule,
  Assignment,
  Unavailability,
  Asset,
  Maintenance,
  Notification,
  SwapRequest,
  Family,
  Visit,
  Meeting,
  Food,
  FoodCategory,
  FoodMove,
  BasketType,
  Basket,
  Ministry,
  Volunteer,
  Roster,
  RosterView,
  Role,
} from "@/lib/junta-types";

export interface UserDoc {
  _id: string;
  email: string;
  name: string;
  phone: string;
  photo_url: string | null;
  role: Role;
  google_sub: string | null;
  created_at: string;
  /** The latest sign-in with Google. */
  last_login_at?: string;
  /** The latest use of the app (updated at most every few minutes). */
  last_seen_at?: string;
  /** When a system owner let this person register churches (null/absent: not allowed). */
  approved_at?: string | null;
}
/** One device that accepts push notifications for a user. */
export interface PushSubscriptionDoc {
  /** SHA-256 of the endpoint, so a device is stored once. */
  _id: string;
  user_id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  created_at: string;
}
/** A reminder already sent, so the daily job never sends it twice. */
export interface ReminderDoc {
  _id: string;
  sent_at: Date;
}
export interface SessionDoc {
  _id: string;
  user_id: string;
  /** The church this session is working in; null until the person picks one. */
  church_id?: string | null;
  expires_at: Date;
  created_at: Date;
}
/** A church (tenant): every piece of data belongs to exactly one. */
export interface ChurchDoc {
  _id: string;
  name: string;
  address: string;
  created_by: string | null;
  created_at: string;
  /** The church made for data that existed before there were churches: its admin completes name and address. */
  needs_setup?: boolean;
}
/** Someone who belongs to no church asks for access; a system owner (ADMIN_EMAILS) decides.
 * Once approved, the person may register their church. */
export interface AccessRequestDoc {
  _id: string;
  user_id: string;
  email: string;
  /** The person's name, for whoever approves. */
  user_name: string;
  status: "pending" | "approved" | "refused";
  created_at: string;
  decided_at: string | null;
}
/** Who administers a church, by login e-mail (members get in through their member record). */
export interface MembershipDoc {
  _id: string;
  church_id: string;
  email: string;
  role: "admin";
  created_at: string;
}
type Stored<T extends { id: string }> = Omit<T, "id"> & { _id: string; church_id?: string };

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

let clientPromise: Promise<MongoClient> | undefined;
let indexesReady: Promise<unknown> | undefined;

async function database(): Promise<Db> {
  clientPromise ??= new MongoClient(env("MONGODB_URI")).connect().catch((error: unknown) => {
    clientPromise = undefined;
    throw error;
  });
  const db = (await clientPromise).db(process.env["MONGODB_DB"] || "junta");
  indexesReady ??= ensureIndexes(db).catch((error: unknown) => {
    indexesReady = undefined;
    throw error;
  });
  await indexesReady;
  return db;
}

/** Collections whose documents belong to one church (they carry `church_id`). */
const TENANT_COLLECTIONS = [
  "members",
  "service_functions",
  "services",
  "schedules",
  "assignments",
  "unavailability",
  "maintenance",
  "assets",
  "notifications",
  "swap_requests",
  "families",
  "visits",
  "meetings",
  "foods",
  "food_categories",
  "basket_types",
  "baskets",
  "food_moves",
  "ministries",
  "volunteers",
  "rosters",
  "roster_views",
  "public_links",
  "memberships",
  "elections",
  "election_nominations",
  "election_ballots",
  "election_votes",
] as const;
/** The church that received the data saved before there were churches. */
export const LEGACY_CHURCH_ID = "00000000-0000-4000-8000-000000000001";

/** Data saved before there were churches goes to one church, whose admins are the old admins. */
async function migrateToChurches(db: Db) {
  const orphan = { church_id: { $exists: false } };
  const pending = await Promise.all(
    TENANT_COLLECTIONS.filter((n) => n !== "memberships").map(async (n) =>
      (await db.collection(n).countDocuments(orphan, { limit: 1 })) ? n : null,
    ),
  );
  const names = pending.filter((n): n is NonNullable<typeof n> => Boolean(n));
  if (!names.length) return;
  await db.collection<ChurchDoc>("churches").updateOne(
    { _id: LEGACY_CHURCH_ID },
    {
      $setOnInsert: {
        name: "Minha igreja",
        address: "",
        created_by: null,
        created_at: nowIso(),
        needs_setup: true,
      },
    },
    { upsert: true },
  );
  for (const n of names)
    await db.collection(n).updateMany(orphan, { $set: { church_id: LEGACY_CHURCH_ID } });
  // Whoever was admin stays admin of that church.
  const oldAdmins = await db
    .collection<UserDoc>("users")
    .find({ role: "admin" }, { projection: { email: 1 } })
    .toArray();
  const emails = [...new Set([...adminEmails(), ...oldAdmins.map((u) => u.email.toLowerCase())])];
  for (const email of emails)
    await db
      .collection<MembershipDoc>("memberships")
      .updateOne(
        { church_id: LEGACY_CHURCH_ID, email },
        { $setOnInsert: { _id: newId(), role: "admin", created_at: nowIso() } },
        { upsert: true },
      );
}

async function ensureIndexes(db: Db) {
  await migrateToChurches(db);
  // Unique per church now, not across the whole database.
  const drop = (collection: string, name: string) =>
    db
      .collection(collection)
      .dropIndex(name)
      .catch(() => undefined);
  await Promise.all([
    drop("members", "email_1"),
    drop("members", "email_unique"),
    drop("service_functions", "name_1"),
    drop("schedules", "month_1"),
    drop("unavailability", "user_id_1_date_1"),
    drop("rosters", "ministry_id_1_date_1"),
  ]);
  // Member e-mail is optional: unique only among the church's members that have one.
  await db.collection("members").createIndex(
    { church_id: 1, email: 1 },
    {
      name: "church_email_unique",
      unique: true,
      partialFilterExpression: { email: { $type: "string" } },
    },
  );
  await Promise.all([
    ...TENANT_COLLECTIONS.map((n) => db.collection(n).createIndex({ church_id: 1 })),
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("memberships").createIndex({ email: 1 }),
    db.collection("access_requests").createIndex({ user_id: 1, created_at: -1 }),
    db.collection("access_requests").createIndex({ status: 1, created_at: -1 }),
    db
      .collection("memberships")
      .createIndex({ church_id: 1, email: 1 }, { unique: true, name: "church_email_unique" }),
    db.collection("service_functions").createIndex({ church_id: 1, name: 1 }, { unique: true }),
    db.collection("schedules").createIndex({ church_id: 1, month: 1 }, { unique: true }),
    db.collection("assignments").createIndex({ schedule_id: 1, date: 1 }),
    db
      .collection("unavailability")
      .createIndex({ church_id: 1, user_id: 1, date: 1 }, { unique: true }),
    db.collection("notifications").createIndex({ user_id: 1, created_at: -1 }),
    db.collection("visits").createIndex({ week_start: 1 }),
    // A family may get more than one basket a month: the old one-per-month index goes away.
    db
      .collection("baskets")
      .dropIndex("family_id_1_month_1")
      .catch(() => undefined),
    db.collection("baskets").createIndex({ month: 1 }),
    db.collection("food_moves").createIndex({ food_id: 1 }),
    db
      .collection("rosters")
      .createIndex({ church_id: 1, ministry_id: 1, date: 1 }, { unique: true }),
    db.collection("push_subscriptions").createIndex({ user_id: 1 }),
    db.collection("meetings").createIndex({ share_token: 1 }, { sparse: true }),
    db
      .collection("election_nominations")
      .createIndex({ election_id: 1, user_id: 1, position_id: 1 }, { unique: true }),
    // One ballot per person and position: the guard against voting twice.
    db
      .collection("election_ballots")
      .createIndex({ election_id: 1, user_id: 1, position_id: 1 }, { unique: true }),
    db.collection("election_votes").createIndex({ election_id: 1, position_id: 1 }),
    // Old reminder marks clean themselves up after 30 days.
    db.collection("reminders").createIndex({ sent_at: 1 }, { expireAfterSeconds: 30 * 86_400 }),
  ]);
}

export async function collections() {
  const db = await database();
  const c = <T extends Document>(name: string) => db.collection<T>(name) as Collection<T>;
  return {
    users: c<UserDoc>("users"),
    sessions: c<SessionDoc>("sessions"),
    churches: c<ChurchDoc>("churches"),
    memberships: c<MembershipDoc>("memberships"),
    accessRequests: c<AccessRequestDoc>("access_requests"),
    members: c<Stored<Member>>("members"),
    functions: c<Stored<ServiceFunction>>("service_functions"),
    services: c<Stored<Service>>("services"),
    schedules: c<Stored<Schedule>>("schedules"),
    assignments: c<Stored<Assignment>>("assignments"),
    unavailability: c<Stored<Unavailability>>("unavailability"),
    maintenance: c<Stored<Maintenance>>("maintenance"),
    assets: c<Stored<Asset>>("assets"),
    notifications: c<Stored<Notification>>("notifications"),
    swaps: c<Stored<SwapRequest>>("swap_requests"),
    families: c<Stored<Family>>("families"),
    visits: c<Stored<Visit>>("visits"),
    meetings: c<Stored<Meeting>>("meetings"),
    foods: c<Stored<Food>>("foods"),
    foodCategories: c<Stored<FoodCategory>>("food_categories"),
    basketTypes: c<Stored<BasketType>>("basket_types"),
    baskets: c<Stored<Basket>>("baskets"),
    foodMoves: c<Stored<FoodMove>>("food_moves"),
    ministries: c<Stored<Ministry>>("ministries"),
    volunteers: c<Stored<Volunteer>>("volunteers"),
    rosters: c<Stored<Roster>>("rosters"),
    rosterViews: c<Stored<RosterView>>("roster_views"),
    elections: c<Stored<Election>>("elections"),
    /** Who indicated which names (to let each person edit theirs; never shown with names). */
    electionNominations: c<{
      _id: string;
      election_id: string;
      user_id: string;
      position_id: string;
      names: string[];
      church_id?: string;
    }>("election_nominations"),
    /** That someone voted for a position: kept apart from the vote, so the vote stays secret. */
    electionBallots: c<{
      _id: string;
      election_id: string;
      user_id: string;
      position_id: string;
      church_id?: string;
    }>("election_ballots"),
    /** The votes, without who cast them. */
    electionVotes: c<{
      _id: string;
      election_id: string;
      position_id: string;
      /** null: a blank vote (em branco). */
      candidate_id: string | null;
      church_id?: string;
    }>("election_votes"),
    /** Public links that are not rosters: _id is the secret token. */
    publicLinks: c<{ _id: string; kind: "donations"; created_at: string; church_id?: string }>(
      "public_links",
    ),
    pushSubscriptions: c<PushSubscriptionDoc>("push_subscriptions"),
    reminders: c<ReminderDoc>("reminders"),
  };
}
export type Collections = Awaited<ReturnType<typeof collections>>;

/** Shared by every church: people, logins, devices, churches and sent reminders. */
const GLOBAL = new Set<keyof Collections>([
  "users",
  "sessions",
  "churches",
  "accessRequests",
  "pushSubscriptions",
  "reminders",
]);

type Filter = Record<string, unknown> | undefined;
type BulkOp = Record<string, Record<string, unknown>>;

/**
 * The same collections, seen from inside one church: every read, update and delete is
 * limited to its documents, and every insert is stamped with it. Code that uses this
 * cannot see or touch another church's data, whatever filter it passes.
 */
export function scoped(c: Collections, churchId: string): Collections {
  if (!churchId) throw new Error("Igreja não escolhida.");
  const where = (f: Filter) => ({ ...(f ?? {}), church_id: churchId });
  const stamp = <T extends object>(doc: T) => ({ ...doc, church_id: churchId });
  // church_id never changes through an update.
  const keep = (update: unknown) => {
    if (!update || typeof update !== "object" || Array.isArray(update)) return update;
    const u = { ...(update as Record<string, Record<string, unknown> | undefined>) };
    for (const op of ["$set", "$setOnInsert", "$unset"])
      if (u[op] && "church_id" in u[op]) {
        const { church_id: _, ...rest } = u[op];
        u[op] = rest;
      }
    return u;
  };
  const bulk = (op: BulkOp): BulkOp => {
    const [kind, body] = Object.entries(op)[0] ?? [];
    if (!kind || !body) return op;
    if (kind === "insertOne")
      return { insertOne: { ...body, document: stamp(body["document"] as object) } };
    if (kind === "replaceOne")
      return {
        replaceOne: {
          ...body,
          filter: where(body["filter"] as Filter),
          replacement: stamp(body["replacement"] as object),
        },
      };
    return {
      [kind]: {
        ...body,
        filter: where(body["filter"] as Filter),
        ...("update" in body ? { update: keep(body["update"]) } : {}),
      },
    };
  };
  const wrap = (collection: object) =>
    new Proxy(collection, {
      get(target, prop, receiver) {
        const value: unknown = Reflect.get(target, prop, receiver);
        if (typeof value !== "function") return value;
        const call = (...args: unknown[]) =>
          (value as (...a: unknown[]) => unknown).apply(target, args);
        switch (prop) {
          case "find":
          case "findOne":
          case "countDocuments":
          case "deleteOne":
          case "deleteMany":
          case "findOneAndDelete":
            return (f: Filter, ...rest: unknown[]) => call(where(f), ...rest);
          case "updateOne":
          case "updateMany":
          case "findOneAndUpdate":
            return (f: Filter, update: unknown, ...rest: unknown[]) =>
              call(where(f), keep(update), ...rest);
          case "replaceOne":
          case "findOneAndReplace":
            return (f: Filter, doc: object, ...rest: unknown[]) =>
              call(where(f), stamp(doc), ...rest);
          case "distinct":
            return (key: string, f: Filter, ...rest: unknown[]) => call(key, where(f), ...rest);
          case "insertOne":
            return (doc: object, ...rest: unknown[]) => call(stamp(doc), ...rest);
          case "insertMany":
            return (docs: object[], ...rest: unknown[]) => call(docs.map(stamp), ...rest);
          case "bulkWrite":
            return (ops: BulkOp[], ...rest: unknown[]) => call(ops.map(bulk), ...rest);
          case "aggregate":
            return (pipeline: object[] = [], ...rest: unknown[]) =>
              call([{ $match: { church_id: churchId } }, ...pipeline], ...rest);
          default:
            // Anything else could reach other churches' data: refuse it.
            throw new Error(`Operação não permitida numa igreja: ${String(prop)}`);
        }
      },
    });
  return Object.fromEntries(
    Object.entries(c).map(([name, collection]) => [
      name,
      GLOBAL.has(name as keyof Collections) ? collection : wrap(collection),
    ]),
  ) as Collections;
}

/** Maps Mongo's `_id` to the `id` the app uses. */
export function out<T extends { _id: string }>(doc: T): Omit<T, "_id"> & { id: string } {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id };
}
export const newId = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

/** The system owners: they approve new churches. */
export const isOwner = (email: string) => adminEmails().includes(email.toLowerCase());

export function adminEmails(): string[] {
  return (process.env["ADMIN_EMAILS"] ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
