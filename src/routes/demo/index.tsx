import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/junta-dashboard";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/demo/")({
  head: () => pageHead("Início", "Seu painel na Junta Diaconal."),
  component: Dashboard,
});
