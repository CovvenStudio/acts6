import { createFileRoute } from "@tanstack/react-router";
import { exchangeCode, STATE_COOKIE } from "@/server/google";
import { canSignIn, cookie, signIn } from "@/server/session";

function redirect(location: string, cookies: string[] = []) {
  const headers = new Headers({ location });
  for (const c of [...cookies, cookie(STATE_COOKIE, "", 0)]) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}

/** Which part of the sign-in failed, for the server log (never secret values). */
function failure(error: unknown) {
  const e = error instanceof Error ? error : new Error(String(error));
  const missing = e.message.match(/^Variável de ambiente ausente: (\w+)/)?.[1];
  if (missing) return `configuração ausente: ${missing}`;
  if (/^Mongo/.test(e.name) || /mongo/i.test(e.message))
    return `banco de dados (${e.name}): confira MONGODB_URI e o Network Access do Atlas`;
  if (/Google|Token|Emissor/.test(e.message)) {
    const reason = e.message.match(/"error":\s*"([^"]+)"/)?.[1] ?? e.message;
    return `Google recusou (${reason}): confira GOOGLE_CLIENT_ID/SECRET, APP_URL e a URI de redirecionamento`;
  }
  return "erro inesperado";
}

// Google sends the user back here with a code. Only registered members (or ADMIN_EMAILS) get a session.
export const Route = createFileRoute("/api/auth/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const expected = request.headers
          .get("cookie")
          ?.match(new RegExp(`${STATE_COOKIE}=([^;]+)`))?.[1];
        if (url.searchParams.get("error")) return redirect("/entrar?erro=cancelado");
        if (!code || !state || state !== expected) return redirect("/entrar?erro=expirado");
        try {
          const profile = await exchangeCode(request, code);
          if (!(await canSignIn(profile.email)))
            return redirect(
              `/entrar?erro=nao-cadastrado&email=${encodeURIComponent(profile.email)}`,
            );
          return redirect("/inicio", [await signIn(profile)]);
        } catch (error) {
          console.error(`[auth] Falha no login com Google — ${failure(error)}`, error);
          return redirect("/entrar?erro=falha");
        }
      },
    },
  },
});
