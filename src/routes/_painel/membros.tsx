import { createFileRoute } from "@tanstack/react-router";
import { Members } from "@/components/junta-members";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/membros")({
  head: () => pageHead("Membros", "Membros da Junta Diaconal."),
  component: Members,
});
