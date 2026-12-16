import { createFileRoute } from "@tanstack/react-router";
import { Approvals } from "@/components/system-approvals";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/admin/aprovacoes")({
  head: () => pageHead("Aprovações", "Quem pede acesso para cadastrar a sua igreja."),
  component: Approvals,
});
