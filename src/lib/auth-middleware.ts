import { createMiddleware } from "@tanstack/react-start";

/**
 * Server functions that work inside a church. Checks that the signed-in user still belongs
 * to the church the session is in, and gives the handler that church's collections only:
 * every query is limited to it, so one church never sees another's data.
 */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  // Loaded lazily so the browser bundle never references server-only modules.
  const { currentSession, churchRole } = await import("@/server/session");
  const { collections, scoped } = await import("@/server/db");
  const signed = await currentSession();
  if (!signed) throw new Error("Sua sessão expirou. Entre novamente.");
  const { user, session } = signed;
  const churchId = session.church_id;
  if (!churchId) throw new Error("Escolha a igreja para continuar.");
  const all = await collections();
  const role = await churchRole(all, user, churchId);
  if (!role) throw new Error("Você não tem mais acesso a esta igreja.");
  const church = await all.churches.findOne({ _id: churchId });
  if (!church) throw new Error("Esta igreja não existe mais.");
  return next({
    context: { user, db: scoped(all, churchId), church, admin: role === "admin" },
  });
});

export function assertAdmin(context: { admin: boolean }) {
  if (!context.admin) throw new Error("Apenas administradores podem fazer isso.");
}

/** Signed in, but not yet inside a church: choosing or registering one. All collections. */
export const requireUser = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { currentSession } = await import("@/server/session");
  const { collections } = await import("@/server/db");
  const signed = await currentSession();
  if (!signed) throw new Error("Sua sessão expirou. Entre novamente.");
  return next({ context: { user: signed.user, db: await collections() } });
});

/** Public server functions (no sign-in): only the MongoDB collections. Scope them to the
 * church of the link before reading its data. */
export const withDb = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { collections } = await import("@/server/db");
  return next({ context: { db: await collections() } });
});
