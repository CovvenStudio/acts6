import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Brand } from "@/components/junta-common";
import { RosterGrid } from "@/components/junta-roster-grid";
import { getPublicRoster, getSiteUrl } from "@/lib/junta.functions";
import { shareHead } from "@/lib/metadata";
import { localDate, vistaParam, type EscalaView } from "@/lib/junta-types";
import { PublicSchedule } from "@/components/junta-schedules";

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
    vista: z.enum(["lista", "eventos", "calendario"]).optional(),
  }),
  loaderDeps: ({ search }) => ({ mes: search.mes }),
  loader: async ({ params, deps }) => {
    const [roster, site] = await Promise.all([
      getPublicRoster({
        data: { token: params.token, month: deps.mes ?? localDate().slice(0, 7) },
      }),
      getSiteUrl(),
    ]);
    return { roster, site };
  },
  head: ({ loaderData, params }) =>
    shareHead({
      title: loaderData?.roster
        ? `${loaderData.roster.name} · ${monthTitle(loaderData.roster.month)}`
        : "Escala",
      description: loaderData?.roster
        ? `Quem serve em cada culto em ${monthTitle(loaderData.roster.month).toLowerCase()}. Toque para ver a escala.`
        : "Este link de escala não está mais disponível.",
      site: loaderData?.site ?? "",
      path: `/escala/${params.token}`,
    }),
  component: PublicRoster,
});

function PublicRoster() {
  const { roster } = Route.useLoaderData();
  const { token } = Route.useParams();
  const { vista } = Route.useSearch();
  const navigate = Route.useNavigate();
  const view: EscalaView = vista === "lista" ? "list" : vista === "eventos" ? "events" : "calendar";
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
            search={(prev) => ({ ...prev, mes: shiftMonth(roster.month, -1) })}
            className="public-nav"
            aria-label="Mês anterior"
          >
            <ChevronLeft size={16} />
          </Link>
          <strong>{monthTitle(roster.month)}</strong>
          <Link
            to="/escala/$token"
            params={{ token }}
            search={(prev) => ({ ...prev, mes: shiftMonth(roster.month, 1) })}
            className="public-nav"
            aria-label="Próximo mês"
          >
            <ChevronRight size={16} />
          </Link>
        </nav>
      </div>
      {roster.escala !== undefined ? (
        roster.escala ? (
          <PublicSchedule
            escala={roster.escala}
            month={roster.month}
            view={view}
            onView={(v) =>
              void navigate({
                search: (prev) => ({ ...prev, vista: vistaParam[v] }),
                replace: true,
                resetScroll: false,
              })
            }
          />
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
