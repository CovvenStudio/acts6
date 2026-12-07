import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSession } from "@/lib/junta.functions";

// "/" sends members to their dashboard and everyone else to the login page.
export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    throw redirect({ to: (await getSession()) ? "/inicio" : "/entrar" });
  },
});
