import { createFileRoute } from "@tanstack/react-router";
import { Services } from "@/components/junta-services";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/cultos")({
  head: () => pageHead("Eventos", "Cultos, eventos e funções."),
  component: Services,
});
