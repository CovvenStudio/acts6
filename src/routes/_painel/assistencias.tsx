import { createFileRoute } from "@tanstack/react-router";
import { Assistance } from "@/components/junta-aid";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/assistencias")({
  head: () => pageHead("Assistências", "Famílias assistidas e os cabazes de alimentação."),
  component: Assistance,
});
