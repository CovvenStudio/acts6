import { createMiddleware } from "@tanstack/react-start";

/** Server functions that need a signed-in member. Adds the user and the MongoDB collections to the context. */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  // Loaded lazily so the browser bundle never references server-only modules.
  const { currentUser } = await import("@/server/session");
  const { collections } = await import("@/server/db");
  const user = await currentUser();
  if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
  const db = await collections();
  return next({ context: { user, db, admin: user.role === "admin" } });
});

export function assertAdmin(context: { admin: boolean }) {
  if (!context.admin) throw new Error("Apenas administradores podem fazer isso.");
}

/** Public server functions (no sign-in): only the MongoDB collections. */
export const withDb = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { collections } = await import("@/server/db");
  return next({ context: { db: await collections() } });
});
