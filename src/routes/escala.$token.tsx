import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Brand } from "@/components/junta-common";
import { RosterGrid } from "@/components/junta-roster-grid";
import { getPublicRoster } from "@/lib/junta.functions";
import { dateLabel, localDate } from "@/lib/junta-types";

function shiftMonth(month: string, n: number) {
  const d = new Date(`${month}-15T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return localDate(d).slice(0, 7);
}
function monthTitle(month: string) {
  const label = new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label[0]?.toUpperCase() + label.slice(1);
}

// A roster anyone with the link can see, without signing in.
export const Route = createFileRoute("/escala/$token")({
  validateSearch: z.object({
    mes: z
      .string()
      .regex(/^\d{4}-\d{2}$/)
      .optional(),
  }),
  loaderDeps: ({ search }) => ({ mes: search.mes }),
  loader: ({ params, deps }) =>
    getPublicRoster({ data: { token: params.token, month: deps.mes ?? localDate().slice(0, 7) } }),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.name ?? "Escala"} · Diakon6` },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicRoster,
});

function PublicRoster() {
  const roster = Route.useLoaderData();
  const { token } = Route.useParams();
  if (!roster)
    return (
      <div className="public-page">
        <header className="public-head">
          <Brand />
        </header>
        <div className="public-missing">
          <h1>Este link não está mais disponível</h1>
          <p>Peça o link atualizado a quem organiza a escala.</p>
        </div>
      </div>
    );
  const names = new Map(roster.volunteers.map((v) => [v.id, v.name]));
  return (
    <div className="public-page">
      <header className="public-head">
        <Brand />
        <span>Escala</span>
      </header>
      <div className="public-title">
        <h1>{roster.name}</h1>
        <nav className="aid-month-nav" aria-label="Mês">
          <Link
            to="/escala/$token"
            params={{ token }}
            search={{ mes: shiftMonth(roster.month, -1) }}
            className="public-nav"
            aria-label="Mês anterior"
          >
            <ChevronLeft size={16} />
          </Link>
          <strong>{monthTitle(roster.month)}</strong>
          <Link
            to="/escala/$token"
            params={{ token }}
            search={{ mes: shiftMonth(roster.month, 1) }}
            className="public-nav"
            aria-label="Próximo mês"
          >
            <ChevronRight size={16} />
          </Link>
        </nav>
      </div>
      {roster.escala !== undefined ? (
        roster.escala?.length ? (
          <ol className="pub-escala">
            {roster.escala.map((e) => (
              <li key={`${e.date}|${e.service}|${e.time}`}>
                <header>
                  <strong className="first-cap">
                    {dateLabel(e.date, { weekday: "long", day: "numeric", month: "long" })}
                  </strong>
                  <span>
                    {e.service}
                    {e.time ? ` · ${e.time}` : ""}
                  </span>
                </header>
                <dl>
                  {e.roles.map((r) => (
                    <div key={r.name}>
                      <dt>{r.name}</dt>
                      <dd>{r.people.join(", ")}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        ) : (
          <div className="public-missing">
            <h1>Escala ainda não publicada</h1>
            <p>A escala deste mês aparece aqui assim que a liderança publicá-la.</p>
          </div>
        )
      ) : roster.ministries.length ? (
        <RosterGrid
          ministries={roster.ministries}
          allMinistries={roster.ministries}
          rosters={roster.rosters}
          names={names}
          month={roster.month}
          today={localDate()}
        />
      ) : (
        <p className="help-text">Nenhum ministério nesta escala.</p>
      )}
      <footer className="public-foot">Diakon6 · escala atualizada pela liderança</footer>
    </div>
  );
}
