import { createFileRoute } from "@tanstack/react-router";
import { Profile } from "@/components/junta-profile";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_painel/perfil")({
  head: () => pageHead("Perfil", "Seu perfil, disponibilidade e notificações."),
  component: Profile,
});
