import { createFileRoute } from "@tanstack/react-router";
import { Brand } from "@/components/junta-common";
import { PublicMeetingCard } from "@/components/meeting-public";
import { getPublicMeeting } from "@/lib/junta.functions";
import { demoData } from "@/lib/demo-data";
import type { PublicMeeting } from "@/lib/junta-types";

// An evento avulso for anyone with the link: when, where, the notes. No sign-in, no list of who comes.
export const Route = createFileRoute("/evento/$token")({
  loader: async ({ params }): Promise<PublicMeeting | null> => {
    if (params.token === "demo") return demoData.meetings[0] ?? null;
    return getPublicMeeting({ data: { token: params.token } });
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Evento"} · Diakon6` },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicMeetingPage,
});

function PublicMeetingPage() {
  const meeting = Route.useLoaderData();
  return (
    <div className="public-page pm-page">
      <header className="public-head">
        <Brand />
        <span>Evento</span>
      </header>
      {meeting ? (
        <PublicMeetingCard meeting={meeting} />
      ) : (
        <div className="public-missing">
          <h1>Este evento não está mais disponível</h1>
          <p>Ele pode ter sido cancelado. Fale com quem partilhou o link.</p>
        </div>
      )}
    </div>
  );
}
