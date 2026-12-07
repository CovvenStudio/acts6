// Server-only: Google OAuth 2.0 / OpenID Connect (authorization code flow).
import { env } from "./db";

export const STATE_COOKIE = "junta_oauth_state";

export function appUrl(request: Request) {
  return (process.env["APP_URL"] || new URL(request.url).origin).replace(/\/+$/, "");
}
export const redirectUri = (request: Request) => `${appUrl(request)}/api/auth/callback`;

export function authorizationUrl(request: Request, state: string) {
  const params = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(request),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

interface IdTokenClaims {
  iss: string;
  aud: string;
  exp: number;
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

/** Exchanges the code for tokens. The ID token comes straight from Google over TLS, so its claims can be read directly (OIDC Core 3.1.3.7). */
export async function exchangeCode(request: Request, code: string) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: redirectUri(request),
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok)
    throw new Error(`Google recusou o código (${response.status}): ${await response.text()}`);
  const { id_token } = (await response.json()) as { id_token?: string };
  const payload = id_token?.split(".")[1];
  if (!payload) throw new Error("Resposta do Google sem id_token");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as IdTokenClaims;
  if (!["accounts.google.com", "https://accounts.google.com"].includes(claims.iss))
    throw new Error("Emissor inválido");
  if (claims.aud !== env("GOOGLE_CLIENT_ID"))
    throw new Error("Token emitido para outro aplicativo");
  if (claims.exp * 1000 < Date.now()) throw new Error("Token expirado");
  if (!claims.email || !claims.email_verified) throw new Error("E-mail do Google não verificado");
  return {
    email: claims.email.toLowerCase(),
    name: claims.name ?? "",
    picture: claims.picture ?? null,
    sub: claims.sub,
  };
}
