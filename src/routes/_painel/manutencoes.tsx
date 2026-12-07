import { createFileRoute } from "@tanstack/react-router";
import { MaintenancePage } from "@/components/junta-maintenance";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/manutencoes")({
  head: () => pageHead("Manutenções", "Chamados e patrimônio da igreja."),
  component: MaintenancePage,
});
