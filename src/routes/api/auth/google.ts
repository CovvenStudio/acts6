import { createFileRoute } from "@tanstack/react-router";
import { authorizationUrl, STATE_COOKIE } from "@/server/google";
import { cookie, randomToken } from "@/server/session";

// Starts "Entrar com Google": remembers a random state and sends the browser to Google.
export const Route = createFileRoute("/api/auth/google")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const state = randomToken(16);
        return new Response(null, {
          status: 302,
          headers: {
            location: authorizationUrl(request, state),
            "set-cookie": cookie(STATE_COOKIE, state, 600),
          },
        });
      },
    },
  },
});
