import { createFileRoute } from "@tanstack/react-router";
import { Schedules } from "@/components/junta-schedules";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/escalas")({
  head: () => pageHead("Escalas", "Escalas mensais dos cultos."),
  component: Schedules,
});
