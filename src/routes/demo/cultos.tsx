import { createFileRoute } from "@tanstack/react-router";
import { Services } from "@/components/junta-services";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/demo/cultos")({
  head: () => pageHead("Cultos", "Cultos, eventos e funções."),
  component: Services,
});
