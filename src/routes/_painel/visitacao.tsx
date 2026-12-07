import { createFileRoute } from "@tanstack/react-router";
import { Visits } from "@/components/junta-visits";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/visitacao")({
  head: () => pageHead("Visitação", "Famílias para visitar e os diáconos de cada visita."),
  component: Visits,
});
