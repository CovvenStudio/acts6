import { createFileRoute } from "@tanstack/react-router";
import { SystemChurches } from "@/components/system-lists";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/admin/igrejas")({
  head: () => pageHead("Igrejas", "Todas as igrejas cadastradas."),
  component: SystemChurches,
});
