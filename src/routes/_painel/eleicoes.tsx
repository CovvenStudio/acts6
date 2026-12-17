import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { Elections } from "@/components/junta-elections";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/eleicoes")({
  head: () => pageHead("Eleições", "Cargos, indicações e votação secreta."),
  // ?eleicao=<id> opens one election (the link in the notifications).
  validateSearch: z.object({ eleicao: z.string().optional() }),
  component: ElectionsPage,
});

function ElectionsPage() {
  const { eleicao } = Route.useSearch();
  const navigate = useNavigate({ from: "/eleicoes" });
  return (
    <Elections
      selected={eleicao}
      onSelect={(id) => void navigate({ search: id ? { eleicao: id } : {} })}
    />
  );
}
