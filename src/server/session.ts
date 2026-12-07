// Server-only: login sessions (opaque cookie token, stored hashed in MongoDB).
import { getCookie, deleteCookie } from "@tanstack/react-start/server";
import { collections, adminEmails, newId, nowIso, type UserDoc } from "./db";
import type { SessionUser } from "@/lib/junta-types";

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

/** Who may sign in: an e-mail listed in ADMIN_EMAILS or an active registered member. */
export async function canSignIn(email: string) {
  const c = await collections();
  if (adminEmails().includes(email)) return true;
  return Boolean(await c.members.findOne({ email, active: true }));
}

/** Creates or updates the user after Google confirmed the e-mail, links the member record and opens a session. */
export async function signIn(profile: {
  email: string;
  name: string;
  picture: string | null;
  sub: string;
}) {
  const c = await collections();
  const email = profile.email.toLowerCase();
  const isAdmin = adminEmails().includes(email);
  let user = await c.users.findOne({ email });
  if (!user) {
    user = {
      _id: newId(),
      email,
      name: profile.name || email.split("@")[0] || email,
      phone: "",
      photo_url: profile.picture,
      role: isAdmin ? "admin" : "member",
      google_sub: profile.sub,
      created_at: nowIso(),
    };
    await c.users.insertOne(user);
  } else {
    await c.users.updateOne(
      { _id: user._id },
      {
        $set: {
          google_sub: profile.sub,
          photo_url: profile.picture ?? user.photo_url,
          ...(isAdmin ? { role: "admin" as const } : {}),
        },
      },
    );
  }
  await c.members.updateOne({ email, user_id: null }, { $set: { user_id: user._id } });
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await c.sessions.insertOne({
    _id: await sha256(token),
    user_id: user._id,
    expires_at: expires,
    created_at: new Date(),
  });
  return cookie(SESSION_COOKIE, token, SESSION_DAYS * 86_400);
}

/** Set-Cookie header value for responses built by hand (server routes). */
export function cookie(name: string, value: string, maxAgeSeconds: number) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure() ? "; Secure" : ""}`;
}

export async function currentUser(): Promise<UserDoc | null> {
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
  // Access ends when the member is deactivated (admins keep access).
  if (user.role !== "admin" && !(await c.members.findOne({ user_id: user._id, active: true })))
    return null;
  return user;
}

export async function signOut() {
  const token = getCookie(SESSION_COOKIE);
  if (token) await (await collections()).sessions.deleteOne({ _id: await sha256(token) });
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export const toSessionUser = (u: UserDoc): SessionUser => ({
  id: u._id,
  name: u.name,
  email: u.email,
  photo_url: u.photo_url,
  role: u.role,
});
