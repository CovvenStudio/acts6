import { createFileRoute } from "@tanstack/react-router";
import { Elections } from "@/components/junta-elections";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/demo/eleicoes")({
  head: () => pageHead("Eleições", "Cargos, indicações e votação secreta."),
  component: () => <Elections selected={undefined} onSelect={() => {}} />,
});
