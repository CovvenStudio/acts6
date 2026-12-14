import { createFileRoute } from "@tanstack/react-router";
import { Brand } from "@/components/junta-common";
import { DonationSheet } from "@/components/junta-donations";
import { getPublicDonations } from "@/lib/junta.functions";
import { demoData } from "@/lib/demo-data";
import { donationList, localDate, type PublicDonations } from "@/lib/junta-types";

// The foods the Junta needs, for anyone with the link: no sign-in, no family data.
export const Route = createFileRoute("/doar/$token")({
  loader: async ({ params }): Promise<PublicDonations | null> => {
    if (params.token === "demo") {
      const month = localDate().slice(0, 7);
      return { month, items: donationList(demoData, month) };
    }
    return getPublicDonations({ data: { token: params.token } });
  },
  head: () => ({
    meta: [
      { title: "Alimentos em falta · Diakon6" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicDonationsPage,
});

function PublicDonationsPage() {
  const list = Route.useLoaderData();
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
