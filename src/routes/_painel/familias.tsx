import { createFileRoute } from "@tanstack/react-router";
import { Families } from "@/components/junta-families";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/familias")({
  head: () =>
    pageHead("Famílias", "As famílias que a Junta visita e assiste, com quem mora em cada casa."),
  component: Families,
});
