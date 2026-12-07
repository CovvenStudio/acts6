import { createFileRoute } from "@tanstack/react-router";
import { Ministries } from "@/components/junta-ministries";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/ministerios")({
  head: () => pageHead("Ministérios", "Quem serve em cada ministério e a escala de cada domingo."),
  component: Ministries,
});
