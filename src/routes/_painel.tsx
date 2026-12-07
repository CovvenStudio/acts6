import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getSession } from "@/lib/junta.functions";
import { juntaQuery } from "@/lib/junta-query";
import { JuntaProvider } from "@/components/junta-context";
import { Shell } from "@/components/junta-shell";

// Signed-in area: every page below needs a session and shares the loaded data.
export const Route = createFileRoute("/_painel")({
  beforeLoad: async () => {
    const user = await getSession();
    if (!user) throw redirect({ to: "/entrar" });
    return { user };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(juntaQuery),
  component: SignedInLayout,
});

function SignedInLayout() {
  const { data } = useSuspenseQuery(juntaQuery);
  return (
    <JuntaProvider initial={data}>
      <Shell>
        <Outlet />
      </Shell>
    </JuntaProvider>
  );
}
