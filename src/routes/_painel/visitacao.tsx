import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Visits } from "@/components/junta-visits";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/visitacao")({
  head: () => pageHead("Visitação", "Famílias para visitar e os diáconos de cada visita."),
  // ?familia=<id> (from Famílias) opens the form already on that family.
  validateSearch: z.object({ familia: z.string().optional() }),
  component: Visits,
});
