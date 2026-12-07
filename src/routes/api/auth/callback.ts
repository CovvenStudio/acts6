import { createFileRoute } from "@tanstack/react-router";
import { exchangeCode, STATE_COOKIE } from "@/server/google";
import { canSignIn, cookie, signIn } from "@/server/session";

function redirect(location: string, cookies: string[] = []) {
  const headers = new Headers({ location });
  for (const c of [...cookies, cookie(STATE_COOKIE, "", 0)]) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}

/** Says which part failed (never secret values), so a deploy problem can be found from the page. */
function failure(error: unknown) {
  const e = error instanceof Error ? error : new Error(String(error));
  const missing = e.message.match(/^Variável de ambiente ausente: (\w+)/)?.[1];
  if (missing) return `erro=config&detalhe=${missing}`;
  if (/^Mongo|MongoServerSelection|MongoNetwork/.test(e.name) || /mongo/i.test(e.message))
    return `erro=banco&detalhe=${encodeURIComponent(e.name)}`;
  if (/Google|Token|Emissor|E-mail do Google/.test(e.message)) {
    const reason = e.message.match(/"error":\s*"([^"]+)"/)?.[1] ?? "";
    return `erro=google&detalhe=${encodeURIComponent(reason)}`;
  }
  return "erro=falha";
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
          console.error("[auth] Falha no login com Google", error);
          return redirect(`/entrar?${failure(error)}`);
        }
      },
    },
  },
});
