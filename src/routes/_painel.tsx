import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getSession } from "@/lib/junta.functions";
import { juntaQuery } from "@/lib/junta-query";
import { JuntaProvider } from "@/components/junta-context";
import { Shell } from "@/components/junta-shell";

// Signed-in area: every page below needs a session and shares the loaded data.
export const Route = createFileRoute("/_painel")({
  // Checked once and kept for a few minutes: running it on every page change
  // made each tap on the menu wait for the server. Sign-out clears it.
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData({
      queryKey: ["session"],
      queryFn: () => getSession(),
      staleTime: 5 * 60_000,
    });
    if (!user) throw redirect({ to: "/entrar" });
    // Every page shows one church's data: without one chosen, pick it first.
    if (!user.church_id) throw redirect({ to: "/igrejas" });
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
