import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSession } from "@/lib/junta.functions";

// "/" sends members to their dashboard and everyone else to the login page.
export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await getSession();
    throw redirect({ to: !session ? "/entrar" : session.church_id ? "/inicio" : "/igrejas" });
  },
});
