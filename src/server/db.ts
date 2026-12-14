// Server-only: MongoDB connection and collections. Never import from browser code.
import { MongoClient, type Db, type Collection, type Document } from "mongodb";
import type {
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
  expires_at: Date;
  created_at: Date;
}
type Stored<T extends { id: string }> = Omit<T, "id"> & { _id: string };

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

async function ensureIndexes(db: Db) {
  // Member e-mail is optional: unique only among members that have one.
  const members = db.collection("members");
  const old = (await members.indexes().catch(() => [])).find((i) => i.name === "email_1");
  if (old && !old.partialFilterExpression) await members.dropIndex("email_1");
  await members.createIndex(
    { email: 1 },
    { name: "email_unique", unique: true, partialFilterExpression: { email: { $type: "string" } } },
  );
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("service_functions").createIndex({ name: 1 }, { unique: true }),
    db.collection("schedules").createIndex({ month: 1 }, { unique: true }),
    db.collection("assignments").createIndex({ schedule_id: 1, date: 1 }),
    db.collection("unavailability").createIndex({ user_id: 1, date: 1 }, { unique: true }),
    db.collection("notifications").createIndex({ user_id: 1, created_at: -1 }),
    db.collection("visits").createIndex({ week_start: 1 }),
    // A family may get more than one basket a month: the old one-per-month index goes away.
    db
      .collection("baskets")
      .dropIndex("family_id_1_month_1")
      .catch(() => undefined),
    db.collection("baskets").createIndex({ month: 1 }),
    db.collection("food_moves").createIndex({ food_id: 1 }),
    db.collection("rosters").createIndex({ ministry_id: 1, date: 1 }, { unique: true }),
    db.collection("push_subscriptions").createIndex({ user_id: 1 }),
    db.collection("meetings").createIndex({ share_token: 1 }, { sparse: true }),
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
    /** Public links that are not rosters: _id is the secret token. */
    publicLinks: c<{ _id: string; kind: "donations"; created_at: string }>("public_links"),
    pushSubscriptions: c<PushSubscriptionDoc>("push_subscriptions"),
    reminders: c<ReminderDoc>("reminders"),
  };
}
export type Collections = Awaited<ReturnType<typeof collections>>;

/** Maps Mongo's `_id` to the `id` the app uses. */
export function out<T extends { _id: string }>(doc: T): Omit<T, "_id"> & { id: string } {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id };
}
export const newId = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

export function adminEmails(): string[] {
  return (process.env["ADMIN_EMAILS"] ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
