import { createFileRoute, redirect } from "@tanstack/react-router";
import { ElectionScreen } from "@/components/junta-elections";
import { getSession } from "@/lib/junta.functions";
import { pageHead } from "@/lib/metadata";

// The apuração for the projector: its own page, without the menu or anyone's controls.
export const Route = createFileRoute("/apuracao/$id")({
  head: () => pageHead("Apuração", "Indicações e resultados da eleição, para o telão."),
  beforeLoad: async () => {
    if (!(await getSession())) throw redirect({ to: "/entrar" });
  },
  component: ScreenPage,
});

function ScreenPage() {
  const { id } = Route.useParams();
  return <ElectionScreen id={id} />;
}
