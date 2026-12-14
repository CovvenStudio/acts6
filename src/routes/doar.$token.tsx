import { createFileRoute } from "@tanstack/react-router";
import { Brand } from "@/components/junta-common";
import { DonationSheet } from "@/components/junta-donations";
import { getPublicDonations, getSiteUrl } from "@/lib/junta.functions";
import { shareHead } from "@/lib/metadata";
import { demoData } from "@/lib/demo-data";
import { donationList, localDate, type PublicDonations } from "@/lib/junta-types";

// The foods the Junta needs, for anyone with the link: no sign-in, no family data.
export const Route = createFileRoute("/doar/$token")({
  loader: async ({ params }): Promise<{ list: PublicDonations | null; site: string }> => {
    const month = localDate().slice(0, 7);
    const [list, site] = await Promise.all([
      params.token === "demo"
        ? { month, items: donationList(demoData, month) }
        : getPublicDonations({ data: { token: params.token } }),
      getSiteUrl(),
    ]);
    return { list, site };
  },
  head: ({ loaderData, params }) => {
    const list = loaderData?.list;
    const names = list?.items.map((i) => i.name) ?? [];
    const month = list
      ? new Date(`${list.month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long" })
      : "";
    return shareHead({
      title: "Repartir com quem precisa · Junta Diaconal",
      description: !list
        ? "Este link não está mais disponível."
        : names.length
          ? `${names.length} ${names.length === 1 ? "alimento em falta" : "alimentos em falta"} nos cabazes de ${month}: ${names.slice(0, 4).join(", ")}${names.length > 4 ? ` e mais ${names.length - 4}` : ""}.`
          : "Alimentos não perecíveis para os cabazes das famílias que a igreja acompanha.",
      site: loaderData?.site ?? "",
      path: `/doar/${params.token}`,
    });
  },
  component: PublicDonationsPage,
});

function PublicDonationsPage() {
  const { list } = Route.useLoaderData();
  return (
    <div className="public-page don-page">
      <header className="public-head">
        <Brand />
        <span>Doações</span>
      </header>
      {list ? (
        <DonationSheet items={list.items} month={list.month} />
      ) : (
        <div className="public-missing">
          <h1>Este link não está mais disponível</h1>
          <p>Peça o link atualizado a quem o partilhou consigo.</p>
        </div>
      )}
    </div>
  );
}
