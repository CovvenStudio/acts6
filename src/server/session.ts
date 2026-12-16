// Server-only: login sessions (opaque cookie token, stored hashed in MongoDB).
import { getCookie, deleteCookie } from "@tanstack/react-start/server";
import {
  collections,
  newId,
  nowIso,
  type ChurchDoc,
  type Collections,
  type SessionDoc,
  type UserDoc,
} from "./db";
import type { ChurchChoice, SessionUser } from "@/lib/junta-types";

export const SESSION_COOKIE = "junta_session";
const SESSION_DAYS = 30;
const secure = () =>
  process.env["NODE_ENV"] === "production" && !(process.env["APP_URL"] ?? "").startsWith("http://");

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function randomToken(bytes = 32) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** Creates or updates the user after Google confirmed the e-mail, links the member records and opens a session.
 * Anyone with a Google account may sign in: without a church they are asked to register one. */
export async function signIn(profile: {
  email: string;
  name: string;
  picture: string | null;
  sub: string;
}) {
  const c = await collections();
  const email = profile.email.toLowerCase();
  let user = await c.users.findOne({ email });
  if (!user) {
    user = {
      _id: newId(),
      email,
      name: profile.name || email.split("@")[0] || email,
      phone: "",
      photo_url: profile.picture,
      role: "member",
      google_sub: profile.sub,
      created_at: nowIso(),
      last_login_at: nowIso(),
    };
    await c.users.insertOne(user);
  } else {
    await c.users.updateOne(
      { _id: user._id },
      {
        $set: {
          google_sub: profile.sub,
          photo_url: profile.picture ?? user.photo_url,
          last_login_at: nowIso(),
        },
      },
    );
  }
  // The member records with this e-mail, in every church.
  await c.members.updateMany({ email, user_id: null }, { $set: { user_id: user._id } });
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await c.sessions.insertOne({
    _id: await sha256(token),
    user_id: user._id,
    church_id: null,
    expires_at: expires,
    created_at: new Date(),
  });
  return cookie(SESSION_COOKIE, token, SESSION_DAYS * 86_400);
}

/** Set-Cookie header value for responses built by hand (server routes). */
export function cookie(name: string, value: string, maxAgeSeconds: number) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure() ? "; Secure" : ""}`;
}

/** The signed-in user and their session (with the church they are working in). */
export async function currentSession(): Promise<{ user: UserDoc; session: SessionDoc } | null> {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;
  const c = await collections();
  const session = await c.sessions.findOne({
    _id: await sha256(token),
    expires_at: { $gt: new Date() },
  });
  if (!session) return null;
  const user = await c.users.findOne({ _id: session.user_id });
  if (!user) return null;
  // Remember when the person last used the app; at most once every few minutes, in the background.
  const seen = user.last_seen_at ? Date.parse(user.last_seen_at) : 0;
  if (Date.now() - seen > SEEN_EVERY)
    void c.users
      .updateOne({ _id: user._id }, { $set: { last_seen_at: nowIso() } })
      .catch(() => undefined);
  return { user, session };
}
const SEEN_EVERY = 5 * 60_000;

/** What this user is in a church: admin (by e-mail), member (an active member record) or nothing. */
export async function churchRole(
  c: Collections,
  user: Pick<UserDoc, "_id" | "email">,
  churchId: string,
): Promise<"admin" | "member" | null> {
  const email = user.email.toLowerCase();
  if (await c.memberships.findOne({ church_id: churchId, email, role: "admin" })) return "admin";
  const member = await c.members.findOne({
    church_id: churchId,
    active: true,
    $or: [{ user_id: user._id }, { email }],
  });
  return member ? "member" : null;
}

/** Every church this user may open, with their role in it. */
export async function churchesOf(
  c: Collections,
  user: Pick<UserDoc, "_id" | "email">,
): Promise<ChurchChoice[]> {
  const email = user.email.toLowerCase();
  const [admin, member] = await Promise.all([
    c.memberships.find({ email, role: "admin" }, { projection: { church_id: 1 } }).toArray(),
    c.members
      .find(
        { active: true, $or: [{ user_id: user._id }, { email }] },
        { projection: { church_id: 1 } },
      )
      .toArray(),
  ]);
  const adminIds = new Set(admin.map((m) => m.church_id));
  const ids = [...new Set([...adminIds, ...member.map((m) => m.church_id ?? "")])].filter(Boolean);
  const churches = await c.churches
    .find({ _id: { $in: ids } })
    .sort({ name: 1 })
    .toArray();
  return churches.map((ch: ChurchDoc) => ({
    id: ch._id,
    name: ch.name,
    address: ch.address,
    admin: adminIds.has(ch._id),
    needs_setup: Boolean(ch.needs_setup),
  }));
}

/** Switches the session to a church (null: back to the church picker). */
export async function setSessionChurch(churchId: string | null) {
  const token = getCookie(SESSION_COOKIE);
  if (!token) throw new Error("Sua sessão expirou. Entre novamente.");
  const c = await collections();
  await c.sessions.updateOne({ _id: await sha256(token) }, { $set: { church_id: churchId } });
}

export async function signOut() {
  const token = getCookie(SESSION_COOKIE);
  if (token) await (await collections()).sessions.deleteOne({ _id: await sha256(token) });
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export const toSessionUser = (u: UserDoc, churchId: string | null): SessionUser => ({
  id: u._id,
  name: u.name,
  email: u.email,
  photo_url: u.photo_url,
  church_id: churchId,
});
