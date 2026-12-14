import { createFileRoute } from "@tanstack/react-router";
import { Brand } from "@/components/junta-common";
import { PublicMeetingCard } from "@/components/meeting-public";
import { getPublicMeeting, getSiteUrl } from "@/lib/junta.functions";
import { shareHead } from "@/lib/metadata";
import { demoData } from "@/lib/demo-data";
import { dateLabel, type PublicMeeting } from "@/lib/junta-types";

// An evento avulso for anyone with the link: when, where, the notes. No sign-in, no list of who comes.
export const Route = createFileRoute("/evento/$token")({
  loader: async ({ params }): Promise<{ meeting: PublicMeeting | null; site: string }> => {
    const [meeting, site] = await Promise.all([
      params.token === "demo"
        ? (demoData.meetings[0] ?? null)
        : getPublicMeeting({ data: { token: params.token } }),
      getSiteUrl(),
    ]);
    return { meeting, site };
  },
  head: ({ loaderData, params }) => {
    const m = loaderData?.meeting;
    const day = m ? dateLabel(m.date, { weekday: "long", day: "numeric", month: "long" }) : "";
    return shareHead({
      title: m?.title ?? "Evento",
      description: m
        ? `${day[0]?.toUpperCase()}${day.slice(1)} · ${m.time}${m.end_time ? `–${m.end_time}` : ""} · ${
            m.mode === "online" ? "Online" : m.place || m.address || "Presencial"
          }`
        : "Este evento não está mais disponível.",
      site: loaderData?.site ?? "",
      path: `/evento/${params.token}`,
    });
  },
  component: PublicMeetingPage,
});

function PublicMeetingPage() {
  const { meeting } = Route.useLoaderData();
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
