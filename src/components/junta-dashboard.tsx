import {
  CalendarDays,
  ArrowRight,
  Wrench,
  CalendarX,
  Plus,
  Users,
  AlarmClock,
  Church,
  HeartHandshake,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { findMe } from "@/lib/junta-types";
import { Tag, DutyLabel } from "./junta-common";
import { dateLabel, localDate, sundayLineup, weekLabel } from "@/lib/junta-types";
import { Link, useNavigate } from "@tanstack/react-router";
import { OrbitStage, type OrbitItem } from "./junta-orbit";
/** part / whole, 0 when there is no whole. */
const share = (part: number, whole: number) => (whole ? Math.min(1, part / whole) : 0);

export function Dashboard() {
  const { data, setOpenAvailability, setOpenMaintenance } = useJunta();
  const navigate = useNavigate();
  const now = localDate(),
    month = now.slice(0, 7);
  const member = findMe(data);
  // Members only receive published escalas; admins also see drafts (marked as such).
  const visible = new Set(data.schedules.map((s) => s.id));
  const drafts = new Set(data.schedules.filter((s) => s.status === "draft").map((s) => s.id));
  const timeOf = (serviceId: string) => data.services.find((s) => s.id === serviceId)?.time ?? "";
  const upcoming = data.assignments
    .filter((a) => a.date >= now && visible.has(a.schedule_id))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || timeOf(a.service_id).localeCompare(timeOf(b.service_id)),
    );
  const mine = upcoming.filter((a) => a.member_id === member?.id);
  const pending = data.maintenance.filter((m) => m.status !== "Concluído");
  const late = pending.filter((m) => m.due_date && m.due_date < now);
  const schedulesTo = "/escalas" as const;
  const demoSchedulesTo = "/demo/escalas" as const;
  const monthName = new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
  });
  const mineThisMonth = data.assignments.filter(
    (a) => a.member_id === member?.id && a.date.startsWith(month) && visible.has(a.schedule_id),
  );
  const inactive = data.members.filter((m) => !m.active).length;
  const stats = [
    {
      label: `Minhas escalas em ${monthName}`,
      value: mineThisMonth.length,
      detail: `${mineThisMonth.filter((a) => a.date >= now).length} ainda por vir`,
      alert: false,
      icon: CalendarDays,
      tone: "blue",
      progress: share(mineThisMonth.filter((a) => a.date < now).length, mineThisMonth.length),
    },
    {
      label: "Membros ativos",
      value: data.members.filter((m) => m.active).length,
      detail: inactive ? `${inactive} inativo${inactive > 1 ? "s" : ""}` : "Nenhum inativo",
      alert: false,
      icon: Users,
      tone: "teal",
      progress: share(data.members.length - inactive, data.members.length),
    },
    {
      label: "Manutenções abertas",
      value: pending.length,
      detail: `${pending.filter((m) => m.status === "Em andamento").length} em andamento`,
      alert: false,
      icon: Wrench,
      tone: "amber",
      progress: share(pending.filter((m) => m.status === "Em andamento").length, pending.length),
    },
    {
      label: "Manutenções atrasadas",
      value: late.length,
      detail: late.length ? "Prazo vencido" : "Nenhuma com prazo vencido",
      alert: late.length > 0,
      icon: AlarmClock,
      tone: late.length ? "red" : "green",
      progress: share(late.length, pending.length),
    },
  ];
  const myNext = mine[0];
  const myNextService = data.services.find((s) => s.id === myNext?.service_id);
  const myNextDuties = (myNextService?.duties ?? []).filter((d) => myNext?.duties.includes(d.id));
  const myNextPartners = upcoming
    .filter(
      (a) =>
        a.date === myNext?.date &&
        a.service_id === myNext?.service_id &&
        a.member_id !== member?.id &&
        a.member_id,
    )
    .map((a) => data.members.find((m) => m.id === a.member_id)?.name.split(" ")[0])
    .filter(Boolean);
  const daysUntil = myNext
    ? Math.round(
        (new Date(`${myNext.date}T12:00:00`).getTime() - new Date(`${now}T12:00:00`).getTime()) /
          86_400_000,
      )
    : 0;
  const whenLabel = daysUntil === 0 ? "Hoje" : daysUntil === 1 ? "Amanhã" : `Em ${daysUntil} dias`;
  const today = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const go = (to: string) => void navigate({ to });
  const route = <T extends string, D extends string>(real: T, demo: D) => (data.demo ? demo : real);
  const sunday = sundayLineup(data);
  const sundayPeople =
    sunday.services.reduce((n, s) => n + s.people.length, 0) +
    sunday.ministries.reduce((n, m) => n + m.people.length, 0);
  const sundayGaps = sunday.ministries.reduce((n, m) => n + m.vacancies, 0);
  const myVisitList = data.visits
    .filter(
      (v) =>
        member &&
        v.member_ids.includes(member.id) &&
        (v.status === "pending" || (v.status === "scheduled" && (v.date ?? "") >= now)),
    )
    .sort((a, b) =>
      `${a.date ?? a.week_start}${a.time ?? ""}`.localeCompare(
        `${b.date ?? b.week_start}${b.time ?? ""}`,
      ),
    );
  const orbitItems: OrbitItem[] = [
    {
      id: "upcoming",
      label: "Próximas Escalas",
      short: "Escalas",
      icon: <CalendarDays size={22} strokeWidth={1.8} />,
      tone: "blue",
      badge: mine.length,
      lead: mine.length
        ? `Você tem ${mine.length} ${mine.length === 1 ? "escala marcada" : "escalas marcadas"} daqui para frente.`
        : "Nenhuma escala sua por enquanto. As próximas aparecem aqui quando forem publicadas.",
      points: mine.slice(0, 6).map((a) => {
        const s = data.services.find((v) => v.id === a.service_id);
        const duties = (s?.duties ?? []).filter((d) => a.duties.includes(d.id));
        const role = duties.length
          ? duties.map((d) => d.name).join(" / ")
          : data.functions.find((f) => f.id === a.function_id)?.name;
        return {
          title: `${dateLabel(a.date, { day: "numeric", month: "short" }).replace(".", "")} · ${s?.name ?? "Culto"}`,
          sub: `${dateLabel(a.date, { weekday: "long" })}, ${s?.time ?? ""}${role ? ` · ${role}` : ""}${drafts.has(a.schedule_id) ? " · rascunho" : ""}`,
          tone: a.id === myNext?.id ? ("mine" as const) : ("info" as const),
          tag: a.id === myNext?.id ? "Próxima" : undefined,
        };
      }),
      empty: "Sem escalas à frente.",
      facts: [
        { label: `Em ${monthName}`, value: `${mineThisMonth.length}×` },
        { label: "A próxima", value: myNext ? whenLabel : "—" },
      ],
      actions: [
        {
          label: "Ver escalas",
          primary: true,
          icon: <ArrowRight size={14} />,
          onClick: () => go(route("/escalas", "/demo/escalas")),
        },
        {
          label: "Marcar indisponibilidade",
          icon: <CalendarX size={14} />,
          onClick: () => setOpenAvailability(true),
        },
      ],
      preview: {
        value: mine.length,
        caption: mine.length === 1 ? "escala à frente" : "escalas à frente",
      },
    },
    {
      id: "sunday",
      label: "No próximo domingo",
      short: "Domingo",
      icon: <Church size={22} strokeWidth={1.8} />,
      tone: "violet",
      lead: `Quem serve ${sunday.date === now ? "hoje" : `no domingo, ${dateLabel(sunday.date, { day: "numeric", month: "long" })}`}: diáconos e ministérios.`,
      points: [
        ...sunday.services.map((s) => ({
          title: `${s.name} · ${s.time}`,
          sub: `Diáconos: ${s.people.join(", ")}`,
          tone: member && s.member_ids.includes(member.id) ? ("mine" as const) : ("info" as const),
          tag: member && s.member_ids.includes(member.id) ? "Você" : undefined,
        })),
        ...sunday.ministries.map((m) => ({
          title: m.name,
          sub: m.people.length
            ? `${m.people.join(", ")}${m.vacancies ? ` · ${m.vacancies} ${m.vacancies === 1 ? "vaga" : "vagas"}` : ""}`
            : "Sem escala",
          tone: m.vacancies ? ("warn" as const) : undefined,
        })),
      ],
      empty: "Ninguém escalado ainda para este domingo.",
      facts: [
        {
          label: "Data",
          value: dateLabel(sunday.date, { day: "numeric", month: "short" }).replace(".", ""),
        },
        { label: "Servindo", value: sundayPeople },
        { label: "Vagas", value: sundayGaps },
      ],
      actions: [
        {
          label: "Ministérios",
          primary: true,
          icon: <ArrowRight size={14} />,
          onClick: () => go(route("/ministerios", "/demo/ministerios")),
        },
        {
          label: "Escala dos diáconos",
          onClick: () => go(route("/escalas", "/demo/escalas")),
        },
      ],
      preview: { value: sundayPeople, caption: "pessoas servindo" },
    },
    {
      id: "care",
      label: "Cuidados com a igreja",
      short: "Cuidados",
      icon: <Wrench size={22} strokeWidth={1.8} />,
      tone: late.length ? "red" : "amber",
      badge: pending.length,
      lead: pending.length
        ? "Os chamados de manutenção que ainda estão abertos."
        : "Tudo em dia: nenhum chamado aberto.",
      points: pending.slice(0, 6).map((m) => {
        const overdue = Boolean(m.due_date && m.due_date < now);
        return {
          title: m.title,
          sub: `${data.assets.find((a) => a.id === m.asset_id)?.location ?? "Igreja"} · ${
            m.due_date ? `${overdue ? "venceu" : "prazo"} ${dateLabel(m.due_date)}` : "sem prazo"
          }`,
          tone: overdue ? ("danger" as const) : undefined,
        };
      }),
      empty: "Nenhum chamado aberto.",
      facts: [
        { label: "Abertos", value: pending.length },
        { label: "Em andamento", value: pending.filter((m) => m.status === "Em andamento").length },
        { label: "Atrasados", value: late.length },
      ],
      actions: [
        {
          label: "Ver todos",
          primary: true,
          icon: <ArrowRight size={14} />,
          onClick: () => go(route("/manutencoes", "/demo/manutencoes")),
        },
        {
          label: "Abrir chamado",
          icon: <Plus size={14} />,
          onClick: () => setOpenMaintenance(true),
        },
      ],
      preview: {
        value: late.length || pending.length,
        caption: late.length ? "com prazo vencido" : "chamados abertos",
      },
    },
    ...(member
      ? [
          {
            id: "visits",
            label: "Minhas visitas",
            short: "Visitas",
            icon: <HeartHandshake size={22} strokeWidth={1.8} />,
            tone: "rose",
            badge: myVisitList.length,
            lead: myVisitList.length
              ? "As famílias que você vai visitar."
              : "Quando você for escolhido para uma visita, ela aparece aqui.",
            points: myVisitList.slice(0, 6).map((v) => {
              const partners = v.member_ids
                .filter((id) => id !== member.id)
                .map((id) => data.members.find((m) => m.id === id)?.name.split(" ")[0])
                .filter(Boolean);
              return {
                title: data.families.find((f) => f.id === v.family_id)?.name ?? "Família",
                sub: `${
                  v.date
                    ? `${dateLabel(v.date, { weekday: "short", day: "numeric", month: "short" }).replaceAll(".", "")} · ${v.time ?? ""}`
                    : `A agendar · semana de ${weekLabel(v.week_start)}`
                }${partners.length ? ` · com ${partners.join(" e ")}` : ""}`,
                tone: v.status === "pending" ? ("warn" as const) : ("info" as const),
                onClick: () => go(route("/visitacao", "/demo/visitacao")),
              };
            }),
            empty: "Nenhuma visita sua por enquanto.",
            facts: [
              {
                label: "A agendar",
                value: myVisitList.filter((v) => v.status === "pending").length,
              },
              {
                label: "Agendadas",
                value: myVisitList.filter((v) => v.status === "scheduled").length,
              },
            ],
            actions: [
              {
                label: "Visitação",
                primary: true,
                icon: <ArrowRight size={14} />,
                onClick: () => go(route("/visitacao", "/demo/visitacao")),
              },
            ],
            preview: {
              value: myVisitList.length,
              caption: myVisitList.length === 1 ? "visita por fazer" : "visitas por fazer",
            },
          },
        ]
      : []),
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">{today[0]?.toUpperCase() + today.slice(1)}</h1>
          <p className="heading-subtitle">
            {data.profile.name ? `${data.profile.name.split(" ")[0]}, ` : ""}
            {mineThisMonth.length
              ? `você serve ${mineThisMonth.length} ${mineThisMonth.length > 1 ? "vezes" : "vez"} em ${monthName}`
              : `você ainda não tem escala em ${monthName}`}
          </p>
        </div>
      </div>
      <section className="next-duty" aria-label="Seu próximo serviço">
        {myNext && myNextService ? (
          <>
            <div className="next-duty-copy">
              <div className="next-duty-label">
                Seu próximo serviço
                {drafts.has(myNext.schedule_id) && <Tag tone="warning">Rascunho</Tag>}
              </div>
              <h2>{myNextService.name}</h2>
              <p className="next-duty-meta">
                {dateLabel(myNext.date, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
                {myNextService.time}
              </p>
              <p className="next-duty-role">
                {myNextDuties.length ? (
                  <DutyLabel names={myNextDuties.map((d) => d.name)} />
                ) : (
                  data.functions.find((f) => f.id === myNext.function_id)?.name
                )}
                {myNextPartners.length > 0 && <span> · com {myNextPartners.join(" e ")}</span>}
              </p>
              <Button asChild className="hero-action">
                <Link to={data.demo ? demoSchedulesTo : schedulesTo}>
                  Ver escala <ArrowRight size={15} />
                </Link>
              </Button>
            </div>
            <div className="next-duty-date" aria-hidden="true">
              <span className="next-duty-when">{whenLabel}</span>
              <strong>{Number(myNext.date.slice(8))}</strong>
              <span>{dateLabel(myNext.date, { month: "long" })}</span>
            </div>
          </>
        ) : (
          <div className="next-duty-copy">
            <div className="next-duty-label">Seu próximo serviço</div>
            <h2>Nenhuma escala sua por vir</h2>
            <p className="next-duty-meta">
              Quando a escala do mês for publicada, seus dias aparecem aqui
            </p>
            <Button asChild className="hero-action">
              <Link to={data.demo ? demoSchedulesTo : schedulesTo}>
                Consultar escalas <ArrowRight size={15} />
              </Link>
            </Button>
          </div>
        )}
      </section>
      <div className="stat-grid">
        {stats.map(({ label, value, detail, alert, icon: Icon, tone, progress }) => (
          <div className="stat" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <span className={`stat-icon icon-${tone}`}>
                <Icon size={14} strokeWidth={2} />
              </span>
            </div>
            <div className={`stat-number ${alert ? "alert" : ""}`}>{value}</div>
            <div className={`stat-meter icon-${tone}`} aria-hidden="true">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <div className="stat-bottom">{detail}</div>
          </div>
        ))}
      </div>
      <OrbitStage label="Sua semana" autoplay={9} items={orbitItems} />
    </>
  );
}
