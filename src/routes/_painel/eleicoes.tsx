import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { Elections } from "@/components/junta-elections";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/eleicoes")({
  head: () => pageHead("Eleições", "Cargos, indicações e votação secreta."),
  // ?eleicao=<id> opens one election (the link in the notifications);
  // &painel=1 is the admins' control panel.
  validateSearch: z.object({
    eleicao: z.string().optional(),
    painel: z.coerce.number().optional(),
  }),
  component: ElectionsPage,
});

function ElectionsPage() {
  const { eleicao, painel } = Route.useSearch();
  const navigate = useNavigate({ from: "/eleicoes" });
  return (
    <Elections
      selected={eleicao}
      control={painel === 1}
      onSelect={(id, control) =>
        void navigate({ search: id ? { eleicao: id, ...(control ? { painel: 1 } : {}) } : {} })
      }
    />
  );
}
