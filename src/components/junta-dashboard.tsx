import {
  CalendarDays,
  Clock,
  ArrowRight,
  Wrench,
  TriangleAlert,
  CalendarX,
  Plus,
  CheckCircle2,
  Users,
  AlarmClock,
  Church,
  HeartHandshake,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { findMe } from "@/lib/junta-types";
import { Tag, Empty, DutyLabel } from "./junta-common";
import { dateLabel, localDate } from "@/lib/junta-types";
import { Link } from "@tanstack/react-router";
import { MyVisits } from "./junta-visits";
import { NextSunday } from "./junta-next-sunday";
import { OrbitStage } from "./junta-orbit";
/** part / whole, 0 when there is no whole. */
const share = (part: number, whole: number) => (whole ? Math.min(1, part / whole) : 0);

export function Dashboard() {
  const { data, setOpenAvailability, setOpenMaintenance } = useJunta();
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
  const myVisits = data.visits.filter(
    (v) =>
      member &&
      v.member_ids.includes(member.id) &&
      (v.status === "pending" || (v.status === "scheduled" && (v.date ?? "") >= now)),
  ).length;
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
      <OrbitStage
        label="Sua semana"
        items={[
          {
            id: "after",
            label: "Depois disso",
            icon: <CalendarDays size={20} strokeWidth={1.9} />,
            tone: "blue",
            badge: Math.max(0, mine.length - 1),
            hint:
              mine.length > 1
                ? `${mine.length - 1} ${mine.length > 2 ? "escalas" : "escala"} depois da próxima`
                : "Nenhuma outra escala",
            content: (
              <>
                <div className="section-heading">
                  <h2>
                    <CalendarDays />
                    Depois disso
                  </h2>
                  <Button variant="link" asChild className="px-0">
                    <Link to={data.demo ? demoSchedulesTo : schedulesTo}>
                      Ver todas <ArrowRight size={14} />
                    </Link>
                  </Button>
                </div>
                {mine.length > 1 ? (
                  mine.slice(1, 4).map((a) => {
                    const s = data.services.find((v) => v.id === a.service_id),
                      fn = data.functions.find((f) => f.id === a.function_id);
                    return (
                      <div className="commitment" key={a.id}>
                        <div className="date-tile">
                          <strong>{Number(a.date.slice(8))}</strong>
                          <span>{dateLabel(a.date, { month: "short" }).replace(".", "")}</span>
                        </div>
                        <div className="commitment-body">
                          <h3>{s?.name}</h3>
                          <div className="meta-line">
                            <Clock />
                            {s?.time} <span>·</span> {dateLabel(a.date, { weekday: "long" })}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {(() => {
                            const duties = (s?.duties ?? []).filter((d) => a.duties.includes(d.id));
                            return duties.length ? (
                              <Tag tone="info">
                                <DutyLabel names={duties.map((d) => d.name)} />
                              </Tag>
                            ) : (
                              <Tag>{fn?.name}</Tag>
                            );
                          })()}
                          {drafts.has(a.schedule_id) && <Tag tone="warning">Rascunho</Tag>}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <Empty title="Nenhuma outra escala sua por enquanto">
                    As próximas aparecem aqui quando forem publicadas
                  </Empty>
                )}
                <div className="quick-actions">
                  <Button variant="outline" onClick={() => setOpenAvailability(true)}>
                    <CalendarX />
                    Marcar indisponibilidade
                  </Button>
                  <Button variant="outline" onClick={() => setOpenMaintenance(true)}>
                    <Plus />
                    Abrir chamado
                  </Button>
                </div>
              </>
            ),
          },
          {
            id: "sunday",
            label: "No próximo domingo",
            short: "Domingo",
            icon: <Church size={20} strokeWidth={1.9} />,
            tone: "violet",
            hint: "Diáconos e ministérios",
            content: <NextSunday />,
          },
          {
            id: "care",
            label: "Cuidados com a igreja",
            short: "Cuidados",
            icon: <Wrench size={20} strokeWidth={1.9} />,
            tone: late.length ? "red" : "amber",
            badge: pending.length,
            hint: late.length
              ? `${late.length} com prazo vencido`
              : `${pending.length} ${pending.length === 1 ? "chamado aberto" : "chamados abertos"}`,
            content: (
              <>
                <div className="section-heading">
                  <h2>
                    <TriangleAlert />
                    Cuidados com a igreja
                  </h2>
                  <Button variant="link" asChild className="px-0">
                    <Link to={data.demo ? "/demo/manutencoes" : "/manutencoes"}>
                      Ver todos <ArrowRight size={14} />
                    </Link>
                  </Button>
                </div>
                {pending.length ? (
                  pending.slice(0, 3).map((m) => {
                    const overdue = Boolean(m.due_date && m.due_date < now);
                    return (
                      <div className="alert-row" key={m.id}>
                        <span className="alert-symbol">
                          <Wrench size={17} />
                        </span>
                        <div className="flex-1">
                          <h3>{m.title}</h3>
                          <small>
                            {data.assets.find((a) => a.id === m.asset_id)?.location ?? "Igreja"} ·{" "}
                            {m.due_date ? `Prazo: ${dateLabel(m.due_date)}` : "Sem prazo definido"}
                          </small>
                        </div>
                        <Tag tone={overdue ? "danger" : "warning"}>
                          {overdue ? "Atrasada" : m.priority}
                        </Tag>
                      </div>
                    );
                  })
                ) : (
                  <Empty title="Tudo em dia">
                    <CheckCircle2 className="inline-block mr-1" size={16} /> Nenhum chamado aberto
                  </Empty>
                )}
              </>
            ),
          },
          ...(member
            ? [
                {
                  id: "visits",
                  label: "Minhas visitas",
                  short: "Visitas",
                  icon: <HeartHandshake size={20} strokeWidth={1.9} />,
                  tone: "rose",
                  badge: myVisits,
                  hint: myVisits
                    ? `${myVisits} ${myVisits === 1 ? "visita" : "visitas"} por fazer`
                    : "Nenhuma visita sua",
                  content: <MyVisits />,
                },
              ]
            : []),
        ]}
      />
    </>
  );
}
