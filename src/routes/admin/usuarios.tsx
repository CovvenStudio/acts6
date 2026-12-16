import { createFileRoute } from "@tanstack/react-router";
import { SystemUsers } from "@/components/system-lists";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/admin/usuarios")({
  head: () => pageHead("Usuários", "Todas as pessoas que já entraram."),
  component: SystemUsers,
});
