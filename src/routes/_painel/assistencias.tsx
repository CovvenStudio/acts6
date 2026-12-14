import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Assistance } from "@/components/junta-aid";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/assistencias")({
  head: () => pageHead("Assistências", "Famílias assistidas e os cabazes de alimentação."),
  // ?familia=<id> (from Famílias) opens the form already on that family.
  validateSearch: z.object({ familia: z.string().optional() }),
  component: Assistance,
});
