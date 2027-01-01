import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  ChevronDown,
  Undo2,
  RefreshCw,
  Plus,
  UserPlus,
  Wand2,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Send,
  Trash2,
  Share2,
  Printer,
  CalendarDays,
  Church,
  CalendarX,
  List,
  Repeat,
  TriangleAlert,
  Pencil,
  Clock,
  Link2,
  Link2Off,
  BarChart3,
  CalendarPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { useJunta } from "./junta-context";
import { VisitDetails, VisitEvent } from "./junta-visits";
import { MeetingDetails, MeetingEvent, MeetingForm } from "./junta-meetings";
import { monthVisits, type Visit } from "@/lib/junta-types";
import {
  Avatar,
  Tag,
  Empty,
  Modal,
  Field,
  Submit,
  DutyIcon,
  DutyLabel,
  LevelTag,
} from "./junta-common";
import {
  dateLabel,
  monthLabel,
  localDate,
  shiftMonth,
  type Assignment,
  type Service,
  type JuntaData,
} from "@/lib/junta-types";
import {
  findMe,
  monthMeetings,
  vistaParam,
  type EscalaView,
  type Meeting,
  type PublicEscala,
} from "@/lib/junta-types";
import { JuntaProvider } from "./junta-context";
import { generateSchedule, assignmentWarnings } from "@/lib/scheduler";
import { occursOn, recurrenceLabel } from "@/lib/recurrence";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import {
  getEscalaLink,
  resetEscalaLink,
  generateMonth,
  publishMonth,
  unpublishMonth,
  createSchedule,
  addAssignment,
  removeAssignment,
  fillOccurrence,
  remindOccurrence,
  skipOccurrence,
  restoreOccurrence,
  deleteSchedule,
  changeAssignment,
  requestSwap,
  volunteerSwap,
  resolveSwap,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm } from "@/lib/confirm";
import { Busy } from "./loader";

const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const firstName = (name?: string) => name?.split(" ").slice(0, 2).join(" ");

function demoGenerate(d: JuntaData, month: string): JuntaData {
  const id = crypto.randomUUID();
  const slots = generateSchedule({
    month,
    members: d.members,
    services: d.services,
    unavailable: d.availability,
    history: d.assignments,
  });
  return {
    ...d,
    schedules: [
      ...d.schedules,
      {
        id,
        month,
        status: "draft",
        public_enabled: false,
        public_token: id,
        created_at: new Date().toISOString(),
      },
    ],
    assignments: [
      ...d.assignments,
      ...slots.map((s) => ({ ...s, id: crypto.randomUUID(), schedule_id: id })),
    ],
  };
}

export function Schedules() {
  const { data, act } = useJunta();
  const today = localDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  // A notification links to /escalas?mes=YYYY-MM: show that month.
  const linkedMonth = useRouterState({
    select: (s) => (s.location.search as Record<string, unknown>)["mes"],
  });
  useEffect(() => {
    if (typeof linkedMonth === "string" && /^\d{4}-\d{2}$/.test(linkedMonth)) setMonth(linkedMonth);
  }, [linkedMonth]);
  const [view, setView] = useState<EscalaView>("calendar");
  const [onlyMine, setOnlyMine] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [meetingForm, setMeetingForm] = useState<Meeting | "new" | null>(null);
  const [swapping, setSwapping] = useState<Assignment | null>(null);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const me = findMe(data);
  const schedule = data.schedules.find((s) => s.month === month);
  const items = useMemo(
    () => data.assignments.filter((a) => a.schedule_id === schedule?.id),
    [data.assignments, schedule?.id],
  );
  const shown = onlyMine ? items.filter((a) => a.member_id === me?.id) : items;
  const vacancies = items.filter((a) => !a.member_id).length;
  const warnings = items.filter((a) => a.warning).sort((a, b) => a.date.localeCompare(b.date));
  const service = (id: string) => data.services.find((s) => s.id === id);
  const fn = (id: string) => data.functions.find((f) => f.id === id);
  const member = (id: string | null) => data.members.find((m) => m.id === id);
  const dutyNames = (a: Assignment) =>
    (service(a.service_id)?.duties ?? [])
      .filter((d) => (a.duties ?? []).includes(d.id))
      .map((d) => d.name)
      .join(", ");
  const openSwap = (a: Assignment) =>
    data.swaps.find(
      (s) =>
        s.assignment_id === a.id &&
        (s.status === "Pendente" || s.status === "Aguardando aprovação"),
    );

  // Group by date + service, in chronological order.
  const groups = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of [...shown].sort(
      (x, y) =>
        x.date.localeCompare(y.date) ||
        (service(x.service_id)?.time ?? "").localeCompare(service(y.service_id)?.time ?? ""),
    )) {
      const key = `${a.date}|${a.service_id}`;
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()].map(([key, list]) => ({
      key,
      date: list[0]!.date,
      service: service(list[0]!.service_id),
      list,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, data.services]);

  async function generate() {
    setBusy(true);
    await act(
      async () => {
        const r = await generateMonth({ data: { month } });
        if (r.vacancies)
          toast.warning(`${r.vacancies} vaga(s) ficaram em aberto`, {
            description: "Nenhum membro atendia às regras. Ajuste manualmente.",
          });
      },
      "Escala gerada como rascunho.",
      (d) => demoGenerate(d, month),
    );
    setBusy(false);
  }
  const publish = () =>
    schedule &&
    act(
      () => publishMonth({ data: { id: schedule.id } }),
      "Escala publicada! Os membros foram avisados.",
      (d) => ({
        ...d,
        schedules: d.schedules.map((s) =>
          s.id === schedule.id ? { ...s, status: "published" } : s,
        ),
      }),
    );
  const dropSchedule = (d: JuntaData, id: string): JuntaData => ({
    ...d,
    schedules: d.schedules.filter((s) => s.id !== id),
    assignments: d.assignments.filter((a) => a.schedule_id !== id),
  });
  const removeSchedule = () =>
    schedule &&
    void askConfirm(
      schedule.status === "published"
        ? `Excluir a escala de ${monthLabel(month)}? Ela já foi publicada: os membros deixarão de vê-la.`
        : `Excluir o rascunho de ${monthLabel(month)}?`,
    ).then(
      (ok) =>
        ok &&
        act(
          () => deleteSchedule({ data: { id: schedule.id } }),
          "Escala excluída.",
          (d) => dropSchedule(d, schedule.id),
        ),
    );
  const unpublish = () =>
    schedule &&
    act(
      () => unpublishMonth({ data: { id: schedule.id } }),
      "A escala voltou para rascunho: só administradores a veem.",
      (d) => ({
        ...d,
        schedules: d.schedules.map((s) => (s.id === schedule.id ? { ...s, status: "draft" } : s)),
      }),
    );
  async function regenerate() {
    if (
      !schedule ||
      !(await askConfirm("Gerar de novo? As alterações feitas à mão neste mês serão perdidas.", {
        confirmLabel: "Gerar de novo",
        danger: true,
      }))
    )
      return;
    setBusy(true);
    await act(
      async () => {
        await deleteSchedule({ data: { id: schedule.id } });
        await generateMonth({ data: { month } });
      },
      "Escala gerada de novo como rascunho.",
      (d) => demoGenerate(dropSchedule(d, schedule.id), month),
    );
    setBusy(false);
  }
  const createEmpty = () =>
    act(
      () => createSchedule({ data: { month } }),
      "Escala vazia criada: adicione as pessoas em cada evento.",
      (d) => ({
        ...d,
        schedules: [
          ...d.schedules,
          {
            id: crypto.randomUUID(),
            month,
            status: "draft",
            public_enabled: false,
            public_token: "",
            created_at: new Date().toISOString(),
          },
        ],
      }),
    );

  const hasLink = data.roster_views.some((v) => v.kind === "escala");
  async function copyLink() {
    if (data.demo) {
      toast.info("Na demonstração não há links públicos.", {
        description: "Entre na sua conta para compartilhar a escala.",
      });
      return;
    }
    let token: string;
    try {
      token = await getEscalaLink();
      if (!hasLink) void queryClient.invalidateQueries({ queryKey: ["junta"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar o link.");
      return;
    }
    const url = `${window.location.origin}/escala/${token}?mes=${month}&vista=${vistaParam[view]}`;
    const description =
      schedule?.status === "published"
        ? "Quem tiver o link vê só a escala deste mês, sem precisar entrar."
        : "Este mês ainda é rascunho: quem abrir o link só verá a escala depois de publicada.";
    await navigator.clipboard.writeText(url).then(
      () => toast.success("Link público copiado.", { description }),
      () => toast.info(url, { description }),
    );
  }
  const turnOffLink = () =>
    void askConfirm(
      "Desligar o link público da escala? Quem tiver o link atual deixará de ver a escala. Um novo link pode ser criado depois.",
      { confirmLabel: "Desligar link", danger: true },
    ).then(
      (ok) =>
        ok &&
        act(
          () => resetEscalaLink(),
          "Link público desligado.",
          (d) => ({ ...d, roster_views: d.roster_views.filter((v) => v.kind !== "escala") }),
        ),
    );

  function shareText() {
    const lines = [`*Escala da Junta Diaconal — ${monthLabel(month)}*`];
    for (const g of groups) {
      lines.push(
        "",
        `*${dateLabel(g.date, { weekday: "short", day: "2-digit", month: "2-digit" })} · ${g.service?.name ?? ""} ${g.service?.time ?? ""}*`,
      );
      for (const f of data.functions) {
        const names = g.list
          .filter((a) => a.function_id === f.id)
          .map((a) => {
            const name = firstName(member(a.member_id)?.name) ?? "vaga em aberto";
            const extra = dutyNames(a);
            return extra ? `${name} (${extra})` : name;
          });
        if (names.length) lines.push(`${f.name}: ${names.join(", ")}`);
      }
    }
    return lines.join("\n");
  }

  const counts = data.members
    .filter((m) => m.active)
    .map((m) => ({ m, n: items.filter((a) => a.member_id === m.id).length }))
    .sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...counts.map((c) => c.n));
  const monthSwaps = data.swaps.filter(
    (s) =>
      (s.status === "Pendente" || s.status === "Aguardando aprovação") &&
      items.some((a) => a.id === s.assignment_id),
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Escalas</h1>
          <p className="heading-subtitle">Quem serve em cada culto, mês a mês</p>
        </div>
        <div className="heading-actions">
          <Button
            variant="outline"
            size="icon"
            title="Mês anterior"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <strong className="first-cap min-w-36 text-center">{monthLabel(month)}</strong>
          <Button
            variant="outline"
            size="icon"
            title="Próximo mês"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>

      {!data.services.length && (
        <Empty title="Nenhum culto ou evento cadastrado">
          Cadastre os cultos e eventos em “Eventos” para vê-los no calendário e gerar as escalas.
        </Empty>
      )}

      <div className="filter-bar">
        <div className="flex items-center gap-3 flex-wrap">
          {schedule ? (
            <>
              <Tag tone={schedule.status === "published" ? "" : "warning"}>
                {schedule.status === "published"
                  ? "Publicada"
                  : "Rascunho — só administradores veem"}
              </Tag>
              {data.services.length > 0 && <MonthSummary month={month} items={items} hasSchedule />}
              {warnings.length > 0 && (
                <Popover>
                  <PopoverTrigger className="alert-trigger" title="Ver os alertas">
                    <Tag tone="warning">
                      <TriangleAlert size={11} />
                      {warnings.length} {warnings.length === 1 ? "alerta" : "alertas"}
                      <ChevronDown size={11} />
                    </Tag>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="alert-list">
                    <p>São só avisos: não impedem de publicar.</p>
                    <ul>
                      {warnings.map((a) => (
                        <li key={a.id}>
                          <strong>
                            {dateLabel(a.date, { day: "numeric", month: "short" }).replace(".", "")}
                            {" · "}
                            {member(a.member_id)?.name.trim() ?? "Vaga em aberto"}
                          </strong>
                          <span>{service(a.service_id)?.name}</span>
                          <span className="day-warning">⚠ {a.warning}</span>
                        </li>
                      ))}
                    </ul>
                  </PopoverContent>
                </Popover>
              )}
            </>
          ) : (
            <>
              <Tag tone="neutral">Escala ainda não montada</Tag>
              {data.services.length > 0 && (
                <MonthSummary month={month} items={items} hasSchedule={false} />
              )}
            </>
          )}
        </div>
        <div className="heading-actions">
          <ViewSwitch view={view} onChange={setView} />
          {data.admin && (
            <Button variant="outline" size="sm" onClick={() => setMeetingForm("new")}>
              <CalendarPlus />
              Novo evento
            </Button>
          )}

          {schedule ? (
            <>
              {me && (
                <Button
                  variant={onlyMine ? "default" : "outline"}
                  size="sm"
                  onClick={() => setOnlyMine((v) => !v)}
                >
                  Só as minhas
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Share2 />
                    Compartilhar
                    <ChevronDown className="menu-chevron" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {data.admin && (
                    <DropdownMenuItem onSelect={() => void copyLink()}>
                      <Link2 />
                      Copiar link público
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onSelect={() =>
                      window.open(
                        `https://wa.me/?text=${encodeURIComponent(shareText())}`,
                        "_blank",
                        "noopener",
                      )
                    }
                  >
                    <Share2 />
                    Enviar no WhatsApp
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => window.print()}>
                    <Printer />
                    Imprimir
                  </DropdownMenuItem>
                  {data.admin && hasLink && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={turnOffLink}
                        className="text-destructive focus:text-destructive"
                      >
                        <Link2Off />
                        Desligar link público
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              {data.admin && schedule.status === "draft" && (
                <Button size="sm" onClick={publish}>
                  <Send />
                  Publicar
                </Button>
              )}
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      Escala
                      <ChevronDown className="menu-chevron" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {schedule.status === "published" ? (
                      <DropdownMenuItem onSelect={unpublish}>
                        <Undo2 />
                        Voltar para rascunho
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onSelect={publish}>
                        <Send />
                        Publicar
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={regenerate} disabled={busy}>
                      <RefreshCw />
                      Gerar de novo automaticamente
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={removeSchedule}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 />
                      Excluir escala do mês
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          ) : (
            data.admin && (
              <>
                <Button variant="outline" size="sm" disabled={busy} onClick={createEmpty}>
                  <Plus />
                  Montar manualmente
                </Button>
                <Button size="sm" disabled={busy || !data.services.length} onClick={generate}>
                  <Sparkles />
                  {busy ? <Busy>Gerando…</Busy> : "Gerar automaticamente"}
                </Button>
              </>
            )
          )}
        </div>
      </div>

      {schedule && (
        <>
          {monthSwaps.length > 0 && (
            <section className="mb-6">
              <div className="section-heading">
                <h2>
                  <Repeat />
                  Pedidos de troca
                </h2>
              </div>
              {monthSwaps.map((s) => {
                const a = items.find((x) => x.id === s.assignment_id)!;
                const requester = data.members.find((m) => m.user_id === s.requester_id);
                const volunteer = data.members.find((m) => m.user_id === s.volunteer_id);
                const canVolunteer =
                  s.status === "Pendente" &&
                  me &&
                  s.requester_id !== data.userId &&
                  me.function_ids.includes(a.function_id);
                return (
                  <div className="alert-row" key={s.id}>
                    <span className="alert-symbol">
                      <Repeat size={17} />
                    </span>
                    <div className="flex-1">
                      <h3>
                        {firstName(requester?.name)} · {fn(a.function_id)?.name} ·{" "}
                        {dateLabel(a.date)}
                      </h3>
                      <small>
                        {s.reason || "Sem motivo informado"}
                        {volunteer ? ` · ${firstName(volunteer.name)} se ofereceu` : ""}
                      </small>
                    </div>
                    <Tag tone="warning">{s.status}</Tag>
                    {canVolunteer && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          act(
                            () => volunteerSwap({ data: { id: s.id } }),
                            "Obrigado! Aguardando aprovação.",
                            (d) => ({
                              ...d,
                              swaps: d.swaps.map((x) =>
                                x.id === s.id
                                  ? { ...x, volunteer_id: d.userId, status: "Aguardando aprovação" }
                                  : x,
                              ),
                            }),
                          )
                        }
                      >
                        Assumir
                      </Button>
                    )}
                    {data.admin && (
                      <>
                        {s.volunteer_id && (
                          <Button
                            size="sm"
                            onClick={() =>
                              act(
                                () => resolveSwap({ data: { id: s.id, approve: true } }),
                                "Troca aprovada.",
                                (d) => ({
                                  ...d,
                                  swaps: d.swaps.map((x) =>
                                    x.id === s.id ? { ...x, status: "Aprovada" } : x,
                                  ),
                                  assignments: d.assignments.map((x) =>
                                    x.id === a.id
                                      ? {
                                          ...x,
                                          member_id: volunteer?.id ?? x.member_id,
                                          warning: null,
                                        }
                                      : x,
                                  ),
                                }),
                              )
                            }
                          >
                            Aprovar
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            act(
                              () => resolveSwap({ data: { id: s.id, approve: false } }),
                              "Troca recusada.",
                              (d) => ({
                                ...d,
                                swaps: d.swaps.map((x) =>
                                  x.id === s.id ? { ...x, status: "Recusada" } : x,
                                ),
                              }),
                            )
                          }
                        >
                          Recusar
                        </Button>
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}

      {view === "events" ? (
        <EventsView
          month={month}
          items={items}
          myId={me?.id}
          today={today}
          hasSchedule={Boolean(schedule)}
          onEdit={setEditing}
          onEditMeeting={setMeetingForm}
        />
      ) : view === "calendar" ? (
        <MonthCalendar
          month={month}
          items={items}
          myId={me?.id}
          today={today}
          hasSchedule={Boolean(schedule)}
          onEdit={setEditing}
          onEditMeeting={setMeetingForm}
        />
      ) : !schedule ? (
        <Empty title={`Ainda não há escala para ${monthLabel(month)}`}>
          {data.admin
            ? "Use “Gerar escala do mês”: ela é montada respeitando funções, indisponibilidades e vínculos."
            : "Assim que a escala for publicada, ela aparecerá aqui."}
        </Empty>
      ) : groups.length ? (
        groups.map((g) => (
          <section className="service-list-group" key={g.key}>
            <div className="service-list-heading">
              <div>
                <h3 className="font-bold first-cap">
                  {dateLabel(g.date, { weekday: "long", day: "numeric", month: "long" })}
                </h3>
                <div className="meta-line">
                  <Clock />
                  {g.service?.time} · {g.service?.name}
                </div>
              </div>
              {g.date === today && <Tag>Hoje</Tag>}
            </div>
            {g.list.map((a, i) => {
              const m = member(a.member_id);
              const mine = me && a.member_id === me.id;
              const swap = openSwap(a);
              return (
                <div className="assignment-row" key={a.id}>
                  <div className="assigned-name">
                    {m ? (
                      <Avatar name={m.name} variant={i} photo={m.photo_url} />
                    ) : (
                      <span className="alert-symbol danger">
                        <TriangleAlert size={16} />
                      </span>
                    )}
                    <div>
                      <div className={mine ? "font-bold text-primary" : ""}>
                        {m?.name ?? "Vaga em aberto"}
                        {mine && " (você)"}
                      </div>
                      <small>
                        {fn(a.function_id)?.name}
                        {a.warning ? ` · ⚠ ${a.warning}` : ""}
                      </small>
                      {dutyNames(a) && (
                        <div className="mt-1">
                          <Tag tone="info">
                            <DutyLabel names={[dutyNames(a)]} />
                          </Tag>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {swap && <Tag tone="warning">Troca: {swap.status}</Tag>}
                    {mine && !swap && schedule.status === "published" && a.date >= today && (
                      <Button size="sm" variant="outline" onClick={() => setSwapping(a)}>
                        <Repeat />
                        Pedir troca
                      </Button>
                    )}
                    {data.admin && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Editar vaga"
                          onClick={() => setEditing(a)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Tirar da escala"
                          onClick={() =>
                            void askConfirm(`Tirar ${m?.name ?? "esta vaga"} da escala?`).then(
                              (ok) =>
                                ok &&
                                act(
                                  () => removeAssignment({ data: { id: a.id } }),
                                  "Removido da escala.",
                                  (d) => ({
                                    ...d,
                                    assignments: d.assignments.filter((x) => x.id !== a.id),
                                  }),
                                ),
                            )
                          }
                        >
                          <Trash2 />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        ))
      ) : (
        <Empty title="Nenhuma escala sua neste mês" />
      )}

      {schedule && (
        <>
          {data.admin && (
            <section className="mt-8">
              <div className="section-heading">
                <h2>
                  <BarChart3 />
                  Distribuição no mês
                </h2>
              </div>
              {counts.map(({ m, n }) => (
                <div className="chart-row" key={m.id}>
                  <span className="chart-name">{firstName(m.name)}</span>
                  <span className="chart-bar">
                    <span style={{ width: `${(n / max) * 100}%` }} />
                  </span>
                  <strong className="text-sm w-6 text-right">{n}</strong>
                </div>
              ))}
            </section>
          )}
        </>
      )}

      {editing && <EditAssignment assignment={editing} onClose={() => setEditing(null)} />}
      {meetingForm && (
        <MeetingForm
          meeting={meetingForm === "new" ? null : meetingForm}
          date={month === today.slice(0, 7) ? today : `${month}-01`}
          onClose={() => setMeetingForm(null)}
        />
      )}
      <Modal
        title="Pedir troca"
        description="Os membros habilitados para a função serão avisados."
        open={Boolean(swapping)}
        onClose={() => setSwapping(null)}
      >
        <form
          onSubmit={async (e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason"));
            const a = swapping!;
            setBusy(true);
            const ok = await act(
              () => requestSwap({ data: { assignment_id: a.id, reason } }),
              "Pedido de troca enviado.",
              (d) => ({
                ...d,
                swaps: [
                  ...d.swaps,
                  {
                    id: crypto.randomUUID(),
                    assignment_id: a.id,
                    requester_id: d.userId,
                    volunteer_id: null,
                    reason,
                    status: "Pendente",
                    created_at: new Date().toISOString(),
                  },
                ],
              }),
            );
            setBusy(false);
            if (ok) setSwapping(null);
          }}
        >
          {swapping && (
            <p className="help-text mb-4">
              {service(swapping.service_id)?.name} ·{" "}
              {dateLabel(swapping.date, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
              {fn(swapping.function_id)?.name}
            </p>
          )}
          <Field label="Motivo (opcional)">
            <input name="reason" maxLength={300} placeholder="Ex.: viagem a trabalho" />
          </Field>
          <Submit busy={busy} label="Pedir troca" onCancel={() => setSwapping(null)} />
        </form>
      </Modal>
    </>
  );
}

type OccurrenceStatus = "ok" | "vacancy" | "pending" | "none" | "cancelled";
interface Occurrence {
  date: string;
  service: Service;
  list: Assignment[];
  status: OccurrenceStatus;
  /** Places still to fill: open places in the escala, or fewer people than the culto asks for. */
  missing: number;
}

const statusInfo: Record<OccurrenceStatus, { label: string; icon: string }> = {
  ok: { label: "Escalado", icon: "✓" },
  vacancy: { label: "Vaga em aberto", icon: "⚠" },
  pending: { label: "Sem escala", icon: "○" },
  none: { label: "Sem equipe", icon: "·" },
  cancelled: { label: "Cancelado", icon: "×" },
};

/** Every culto/evento happening in the month (from "Cultos e eventos"), with its escala status. */
function useOccurrences(month: string, items: Assignment[]): Occurrence[] {
  const { data } = useJunta();
  return useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const days = new Date(y ?? 2026, m ?? 1, 0).getDate();
    const out: Occurrence[] = [];
    for (let d = 1; d <= days; d++) {
      const date = `${month}-${String(d).padStart(2, "0")}`;
      const scheduled = new Set(items.filter((a) => a.date === date).map((a) => a.service_id));
      // Cancelled days stay visible (struck through) so they can be brought back.
      const cancelled = (s: Service) =>
        s.skip_dates.includes(date) && occursOn({ ...s, skip_dates: [] }, date);
      const services = data.services
        .filter((s) => (s.active && (occursOn(s, date) || cancelled(s))) || scheduled.has(s.id))
        .sort((a, b) => a.time.localeCompare(b.time));
      for (const service of services) {
        const list = items.filter((a) => a.date === date && a.service_id === service.id);
        const needed = Object.values(service.demands).reduce((n, v) => n + v, 0);
        // What the culto asks for, per função, beyond who is there.
        const short = Object.entries(service.demands).reduce(
          (n, [fid, want]) =>
            n + Math.max(0, want - list.filter((a) => a.function_id === fid && a.member_id).length),
          0,
        );
        const missing = list.length ? Math.max(list.filter((a) => !a.member_id).length, short) : 0;
        const status: OccurrenceStatus =
          cancelled(service) && !list.length
            ? "cancelled"
            : list.length
              ? missing > 0
                ? "vacancy"
                : "ok"
              : needed > 0
                ? "pending"
                : "none";
        out.push({ date, service, list, status, missing });
      }
    }
    return out;
  }, [month, items, data.services]);
}

function MonthSummary({
  month,
  items,
  hasSchedule,
}: {
  month: string;
  items: Assignment[];
  hasSchedule: boolean;
}) {
  const occurrences = useOccurrences(month, items).filter((o) => o.status !== "cancelled");
  const count = (status: OccurrenceStatus) => occurrences.filter((o) => o.status === status).length;
  const vacancy = count("vacancy");
  const places = occurrences.reduce((n, o) => n + o.missing, 0);
  const pending = count("pending");
  return (
    <div className="month-summary">
      <span>{occurrences.length} eventos</span>
      <span>{count("ok")} completos</span>
      {vacancy > 0 && (
        <span className="vacancy">
          {places} {places === 1 ? "vaga em aberto" : "vagas em aberto"} em {vacancy}{" "}
          {vacancy === 1 ? "evento" : "eventos"}
        </span>
      )}
      {pending > 0 && (
        <span className="pending">
          {pending} {hasSchedule ? "fora da escala" : "sem escala"}
        </span>
      )}
    </div>
  );
}

/** One soft colour per culto/evento, stable across months. */
function useTones() {
  const { data } = useJunta();
  return useMemo(() => {
    const order = [...data.services].sort(
      (a, b) => (a.weekday ?? 7) - (b.weekday ?? 7) || a.time.localeCompare(b.time),
    );
    return (serviceId: string) =>
      `tone-${
        Math.max(
          0,
          order.findIndex((s) => s.id === serviceId),
        ) % 6
      }`;
  }, [data.services]);
}

/** One block per culto/evento with every date it has in the month, like the paper escala. */
function EventsView({
  month,
  items,
  myId,
  today,
  hasSchedule,
  onEdit,
  onEditMeeting = () => {},
}: {
  month: string;
  items: Assignment[];
  myId: string | undefined;
  today: string;
  hasSchedule: boolean;
  onEdit: (a: Assignment) => void;
  onEditMeeting?: (m: Meeting) => void;
}) {
  const { data } = useJunta();
  const occurrences = useOccurrences(month, items);
  const tone = useTones();
  const [open, setOpen] = useState<Occurrence | null>(null);
  const visits = monthVisits(data.visits, month);
  const [visit, setVisit] = useState<Visit | null>(null);
  const meetings = monthMeetings(data.meetings, month);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const current =
    open && occurrences.find((o) => o.date === open.date && o.service.id === open.service.id);
  const services = [...data.services]
    .filter((s) => occurrences.some((o) => o.service.id === s.id))
    .sort((a, b) => (a.weekday ?? 7) - (b.weekday ?? 7) || a.time.localeCompare(b.time));

  if (!services.length && !visits.length && !meetings.length)
    return <Empty title="Nenhum culto ou evento neste mês">Cadastre-os em “Eventos”.</Empty>;

  return (
    <>
      <div className="ev-groups">
        {services.map((service) => {
          const list = occurrences.filter((o) => o.service.id === service.id);
          const active = list.filter((o) => o.status !== "cancelled");
          const done = active.filter((o) => o.status === "ok" || o.status === "none").length;
          return (
            <section key={service.id} className={`ev-group ${tone(service.id)}`}>
              <header className="ev-head">
                <span className="ev-dot" aria-hidden="true" />
                <h3>{service.name}</h3>
                <span className="ev-when">
                  {recurrenceLabel(service)} · {service.time}
                </span>
                <span className="ev-count">
                  {done} de {active.length} {active.length === 1 ? "completo" : "completos"}
                </span>
              </header>
              <div className="ev-dates">
                {list.map((o) => {
                  const gaps = o.missing;
                  const people = o.list.filter((a) => a.member_id);
                  return (
                    <button
                      type="button"
                      key={o.date}
                      onClick={() => setOpen(o)}
                      className={[
                        "ev-date",
                        o.status,
                        o.date === today ? "today" : "",
                        o.date < today ? "past" : "",
                      ].join(" ")}
                    >
                      <span className="ev-date-label">
                        <strong>{Number(o.date.slice(8))}</strong>
                        {dateLabel(o.date, { weekday: "short" }).replace(".", "")}
                      </span>
                      {o.status === "cancelled" ? (
                        <span className="cal-event-empty">Cancelado</span>
                      ) : o.list.length ? (
                        <span className="cal-event-people">
                          {people.map((a) => (
                            <Person key={a.id} a={a} service={o.service} myId={myId} />
                          ))}
                          {gaps > 0 && (
                            <span className="cal-event-gap">
                              {gaps} vaga{gaps > 1 ? "s" : ""}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="cal-event-empty">
                          {o.status === "none" ? "Sem equipe" : "Sem escala"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        {meetings.length > 0 && (
          <section className="ev-group meeting-group">
            <header className="ev-head">
              <span className="ev-dot" aria-hidden="true" />
              <h3>Eventos avulsos</h3>
              <span className="ev-when">Reuniões e outros encontros</span>
              <span className="ev-count">
                {meetings.length} {meetings.length === 1 ? "evento" : "eventos"}
              </span>
            </header>
            <div className="ev-dates">
              {meetings.map((m) => (
                <MeetingEvent key={m.id} m={m} className="cal-event" showDate onOpen={setMeeting} />
              ))}
            </div>
          </section>
        )}
        {visits.length > 0 && (
          <section className="ev-group visit-group">
            <header className="ev-head">
              <span className="ev-dot" aria-hidden="true" />
              <h3>Visitas</h3>
              <span className="ev-when">Agendadas pelos diáconos</span>
              <span className="ev-count">
                {visits.length} {visits.length === 1 ? "visita" : "visitas"}
              </span>
            </header>
            <div className="ev-dates">
              {visits.map((v) => (
                <VisitEvent key={v.id} v={v} className="cal-event" showDate onOpen={setVisit} />
              ))}
            </div>
          </section>
        )}
      </div>
      {visit && <VisitDetails visit={visit} onClose={() => setVisit(null)} />}
      {meeting && (
        <MeetingDetails meeting={meeting} onClose={() => setMeeting(null)} onEdit={onEditMeeting} />
      )}
      {current && (
        <Modal
          title={current.service.name}
          description={`${dateLabel(current.date, { weekday: "long", day: "numeric", month: "long" })} · ${current.service.time}`}
          open
          onClose={() => setOpen(null)}
        >
          <EventBody
            o={current}
            myId={myId}
            hasSchedule={hasSchedule}
            hideTitle
            onEdit={(a) => {
              setOpen(null);
              onEdit(a);
            }}
          />
        </Modal>
      )}
    </>
  );
}

function MonthCalendar({
  month,
  items,
  myId,
  today,
  hasSchedule,
  onEdit,
  onEditMeeting = () => {},
}: {
  month: string;
  items: Assignment[];
  myId: string | undefined;
  today: string;
  hasSchedule: boolean;
  onEdit: (a: Assignment) => void;
  onEditMeeting?: (m: Meeting) => void;
}) {
  const { data } = useJunta();
  const occurrences = useOccurrences(month, items);
  const tone = useTones();
  const [open, setOpen] = useState<Occurrence | null>(null);
  const visits = monthVisits(data.visits, month);
  const [visit, setVisit] = useState<Visit | null>(null);
  const meetings = monthMeetings(data.meetings, month);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y ?? 2026, (m ?? 1) - 1, 1).getDay();
  const daysInMonth = new Date(y ?? 2026, m ?? 1, 0).getDate();
  const firstName = (id: string | null) =>
    data.members
      .find((x) => x.id === id)
      ?.name.trim()
      .split(" ")[0];

  // Weekdays with events get a little more room so names are not cut off.
  const busyDays = new Set(
    [
      ...occurrences.map((o) => o.date),
      ...visits.map((v) => v.date ?? ""),
      ...meetings.map((m) => m.date),
    ].map((date) => (first + Number(date.slice(8)) - 1) % 7),
  );
  const columns = {
    gridTemplateColumns: weekdays
      .map((_, i) => (busyDays.has(i) ? "minmax(0, 1.4fr)" : "minmax(0, 1fr)"))
      .join(" "),
  };

  // Phone: one card per week.
  const weekOf = (date: string) => Math.floor((first + Number(date.slice(8)) - 1) / 7);
  const weeks = Array.from({ length: weekOf(`${month}-${daysInMonth}`) + 1 }, (_, w) => {
    const startDay = Math.max(1, w * 7 - first + 1);
    const endDay = Math.min(daysInMonth, w * 7 - first + 7);
    const short = dateLabel(`${month}-01`, { month: "short" }).replace(".", "");
    return {
      w,
      list: occurrences.filter((o) => weekOf(o.date) === w),
      visits: visits.filter((v) => v.date && weekOf(v.date) === w),
      meetings: meetings.filter((m) => weekOf(m.date) === w),
      label: startDay === endDay ? `${startDay} ${short}` : `${startDay}–${endDay} ${short}`,
      current: today.startsWith(month) && weekOf(today) === w,
    };
  });

  const vacancies = (o: Occurrence) => o.missing;
  const current =
    open && occurrences.find((o) => o.date === open.date && o.service.id === open.service.id);

  return (
    <>
      <div className="cal">
        <div className="cal-head" style={columns}>
          {weekdays.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="cal-grid" style={columns}>
          {Array.from({ length: first }, (_, i) => (
            <div className="cal-cell blank" key={`b${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, "0")}`;
            const events = occurrences.filter((o) => o.date === date);
            return (
              <div
                key={date}
                className={[
                  "cal-cell",
                  date === today ? "today" : "",
                  date < today ? "past" : "",
                ].join(" ")}
              >
                <span className="cal-day">{i + 1}</span>
                {events.map((o) => {
                  const gaps = vacancies(o);
                  const people = o.list.filter((a) => a.member_id);
                  return (
                    <button
                      type="button"
                      key={o.service.id}
                      onClick={() => setOpen(o)}
                      className={`cal-event ${tone(o.service.id)} ${o.status}`}
                    >
                      <span className="cal-event-head">
                        <span className="cal-event-title">{o.service.name}</span>
                        <span className="cal-event-time">{o.service.time}</span>
                      </span>
                      {o.list.length ? (
                        <span className="cal-event-people">
                          {people.map((a) => (
                            <Person key={a.id} a={a} service={o.service} myId={myId} />
                          ))}
                          {gaps > 0 && (
                            <span className="cal-event-gap">
                              {gaps} vaga{gaps > 1 ? "s" : ""}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="cal-event-empty">
                          {o.status === "cancelled"
                            ? "Cancelado"
                            : o.status === "none"
                              ? "Sem equipe"
                              : "Sem escala"}
                        </span>
                      )}
                    </button>
                  );
                })}
                {meetings
                  .filter((m) => m.date === date)
                  .map((m) => (
                    <MeetingEvent key={m.id} m={m} className="cal-event" onOpen={setMeeting} />
                  ))}
                {visits
                  .filter((v) => v.date === date)
                  .map((v) => (
                    <VisitEvent key={v.id} v={v} className="cal-event" onOpen={setVisit} />
                  ))}
              </div>
            );
          })}
        </div>
      </div>

      <div className="board-mobile">
        {weeks
          .filter((wk) => wk.list.length || wk.visits.length || wk.meetings.length)
          .map(({ w, list, visits: weekVisits, meetings: weekMeetings, label, current: isNow }) => (
            <section key={w} className={`board-card ${isNow ? "current" : ""}`}>
              <h3>
                {label}
                {isNow && <span className="board-now">esta semana</span>}
              </h3>
              {list.map((o) => (
                <button
                  type="button"
                  key={`${o.date}-${o.service.id}`}
                  className={`board-card-row ${tone(o.service.id)} ${o.status}`}
                  onClick={() => setOpen(o)}
                >
                  <span className="board-card-event">
                    <strong>{o.service.name}</strong>
                    <span>
                      {dateLabel(o.date, { weekday: "short", day: "numeric" }).replace(".", "")} ·{" "}
                      {o.service.time}
                    </span>
                  </span>
                  <span className="cal-event-people">
                    {o.list.length ? (
                      <>
                        {o.list
                          .filter((a) => a.member_id)
                          .map((a) => (
                            <Person key={a.id} a={a} service={o.service} myId={myId} />
                          ))}
                        {vacancies(o) > 0 && (
                          <span className="cal-event-gap">
                            {vacancies(o)} vaga{vacancies(o) > 1 ? "s" : ""}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="cal-event-empty">
                        {o.status === "cancelled"
                          ? "Cancelado"
                          : o.status === "none"
                            ? "Sem equipe"
                            : "Sem escala"}
                      </span>
                    )}
                  </span>
                </button>
              ))}
              {weekMeetings.map((m) => (
                <MeetingEvent
                  key={m.id}
                  m={m}
                  className="board-card-row"
                  showDate
                  onOpen={setMeeting}
                />
              ))}
              {weekVisits.map((v) => (
                <VisitEvent
                  key={v.id}
                  v={v}
                  className="board-card-row"
                  showDate
                  onOpen={setVisit}
                />
              ))}
            </section>
          ))}
      </div>
      {visit && <VisitDetails visit={visit} onClose={() => setVisit(null)} />}
      {meeting && (
        <MeetingDetails meeting={meeting} onClose={() => setMeeting(null)} onEdit={onEditMeeting} />
      )}

      {current && (
        <Modal
          title={current.service.name}
          description={`${dateLabel(current.date, { weekday: "long", day: "numeric", month: "long" })} · ${current.service.time}`}
          open
          onClose={() => setOpen(null)}
        >
          <EventBody
            o={current}
            myId={myId}
            hasSchedule={hasSchedule}
            hideTitle
            onEdit={(a) => {
              setOpen(null);
              onEdit(a);
            }}
          />
        </Modal>
      )}
    </>
  );
}

/** One person in a calendar event: avatar, first name and an icon for each responsibility. */
function Person({
  a,
  service,
  myId,
}: {
  a: Assignment;
  service: Service;
  myId: string | undefined;
}) {
  const { data } = useJunta();
  const index = data.members.findIndex((m) => m.id === a.member_id);
  const member = data.members[index];
  if (!member) return null;
  const duties = service.duties.filter((d) => a.duties.includes(d.id));
  const me = a.member_id === myId;
  return (
    <span className={`cal-person ${me ? "me" : ""}`}>
      <Avatar name={member.name} variant={index} photo={member.photo_url} />
      <span className="cal-person-name">{me ? "Você" : member.name.trim().split(" ")[0]}</span>
      <LevelTag level={member.level} short />
      {duties.map((d) => (
        <span key={d.id} className="cal-person-duty" title={d.name}>
          <DutyIcon name={d.name} size={13} />
        </span>
      ))}
    </span>
  );
}

/** Details of one culto/evento on one day: who serves, duties, vacancies — and, for admins, editing. */
function EventBody({
  o,
  myId,
  hasSchedule,
  hideTitle = false,
  onEdit,
}: {
  o: Occurrence;
  myId: string | undefined;
  hasSchedule: boolean;
  hideTitle?: boolean;
  onEdit: (a: Assignment) => void;
}) {
  const { data, act } = useJunta();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const month = o.date.slice(0, 7);
  const needed = Object.values(o.service.demands).reduce((n, v) => n + v, 0);

  const remove = async (a: Assignment) => {
    const name = data.members.find((m) => m.id === a.member_id)?.name ?? "esta vaga";
    if (!(await askConfirm(`Tirar ${name} de ${o.service.name}?`))) return;
    void act(
      () => removeAssignment({ data: { id: a.id } }),
      "Removido da escala.",
      (d) => ({
        ...d,
        assignments: d.assignments.filter((x) => x.id !== a.id),
      }),
    );
  };

  const when = dateLabel(o.date, { weekday: "long", day: "numeric", month: "long" });
  async function cancelDay() {
    const extra = o.list.length ? ` Quem estava escalado (${o.list.length}) sai da escala.` : "";
    if (!(await askConfirm(`Cancelar ${o.service.name} em ${when}?${extra}`))) return;
    setBusy(true);
    await act(
      () => skipOccurrence({ data: { service_id: o.service.id, date: o.date } }),
      "Cancelado neste dia.",
      (d) => ({
        ...d,
        services: d.services.map((s) =>
          s.id === o.service.id ? { ...s, skip_dates: [...s.skip_dates, o.date] } : s,
        ),
        assignments: d.assignments.filter(
          (a) => !(a.service_id === o.service.id && a.date === o.date),
        ),
      }),
    );
    setBusy(false);
  }
  async function restore() {
    setBusy(true);
    await act(
      () => restoreOccurrence({ data: { service_id: o.service.id, date: o.date } }),
      "Cancelamento desfeito.",
      (d) => ({
        ...d,
        services: d.services.map((s) =>
          s.id === o.service.id
            ? { ...s, skip_dates: s.skip_dates.filter((x) => x !== o.date) }
            : s,
        ),
      }),
    );
    setBusy(false);
  }

  const people = new Set(o.list.filter((a) => a.member_id).map((a) => a.member_id)).size;
  async function remind() {
    if (
      !(await askConfirm(
        `Lembrar ${people === 1 ? "a pessoa escalada" : `as ${people} pessoas escaladas`} em ${o.service.name}? Recebem agora uma notificação no app e no telemóvel.`,
        { confirmLabel: "Enviar lembrete" },
      ))
    )
      return;
    if (data.demo) {
      toast.success("Lembrete enviado.", { description: "Apenas nesta demonstração." });
      return;
    }
    setBusy(true);
    try {
      const r = await remindOccurrence({ data: { service_id: o.service.id, date: o.date } });
      toast.success(
        r.sent === 1 ? "Lembrete enviado a 1 pessoa." : `Lembrete enviado a ${r.sent} pessoas.`,
        r.without_app.length
          ? {
              description: `Sem conta no app, não recebem: ${r.without_app.join(", ")}.`,
            }
          : undefined,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar o lembrete.");
    } finally {
      setBusy(false);
    }
  }

  async function fill() {
    setBusy(true);
    await act(
      async () => {
        const r = await fillOccurrence({ data: { service_id: o.service.id, date: o.date } });
        if (r.vacancies) toast.warning(`${r.vacancies} vaga(s) ficaram em aberto`);
      },
      "Evento preenchido.",
      (d) => {
        const withSchedule = ensureDemoSchedule(d, month);
        const scheduleId = withSchedule.schedules.find((s) => s.month === month)!.id;
        const slots = generateSchedule({
          month,
          members: d.members,
          services: [o.service],
          unavailable: d.availability,
          history: d.assignments,
        }).filter((x) => x.date === o.date);
        return {
          ...withSchedule,
          assignments: [
            ...withSchedule.assignments,
            ...slots.map((x) => ({ ...x, id: crypto.randomUUID(), schedule_id: scheduleId })),
          ],
        };
      },
    );
    setBusy(false);
  }

  return (
    <>
      {!hideTitle && (
        <div className="day-event-head">
          <div>
            <strong>{o.service.name}</strong>
            <span>
              {o.service.time} · {recurrenceLabel(o.service)}
            </span>
          </div>
          <span className={`day-status ${o.status}`}>{statusInfo[o.status].label}</span>
        </div>
      )}
      {o.list.length ? (
        <ul className="day-people">
          {o.list.map((a, i) => {
            const member = data.members.find((x) => x.id === a.member_id);
            const duties = o.service.duties
              .filter((d) => a.duties.includes(d.id))
              .map((d) => d.name);
            return (
              <li key={a.id} className={member ? "" : "open"}>
                {member ? (
                  <Avatar name={member.name} variant={i} photo={member.photo_url} />
                ) : (
                  <span className="day-open-icon">
                    <TriangleAlert size={15} />
                  </span>
                )}
                <div className="day-person">
                  <strong className={a.member_id === myId ? "me" : ""}>
                    {member?.name ?? "Vaga em aberto"}
                    {member && <LevelTag level={member.level} />}
                    {a.member_id === myId && <em>você</em>}
                  </strong>
                  {duties.length > 0 && (
                    <span className="day-duty">
                      <DutyLabel names={duties} />
                    </span>
                  )}
                  {a.warning && <span className="day-warning">⚠ {a.warning}</span>}
                </div>
                {data.admin && (
                  <span className="day-actions">
                    <Button
                      size="icon"
                      variant="ghost"
                      title={member ? "Trocar pessoa" : "Preencher vaga"}
                      onClick={() => onEdit(a)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Tirar da escala"
                      onClick={() => remove(a)}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="help-text mt-2">
          {o.status === "cancelled"
            ? "Este encontro foi cancelado neste dia e não entra na escala."
            : o.status === "none"
              ? "Ninguém precisa ser escalado para este encontro."
              : hasSchedule
                ? "Ainda não há ninguém escalado neste evento."
                : "A escala deste mês ainda não foi montada."}
        </p>
      )}
      {data.admin && o.status === "cancelled" && (
        <div className="day-event-actions">
          <Button size="sm" variant="outline" disabled={busy} onClick={restore}>
            <Undo2 />
            Desfazer cancelamento
          </Button>
        </div>
      )}
      {data.admin && o.status !== "cancelled" && (
        <div className="day-event-actions">
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <UserPlus />
            Adicionar pessoa
          </Button>
          {people > 0 && (
            <Button size="sm" variant="outline" disabled={busy} onClick={remind}>
              <BellRing />
              Lembrar escalados
            </Button>
          )}
          {!o.list.length && needed > 0 && (
            <Button size="sm" disabled={busy} onClick={fill}>
              <Wand2 />
              {busy ? <Busy>Preenchendo…</Busy> : "Preencher automaticamente"}
            </Button>
          )}
          {!o.service.event_date && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              className="text-destructive hover:text-destructive ml-auto"
              onClick={cancelDay}
            >
              <CalendarX />
              Cancelar neste dia
            </Button>
          )}
        </div>
      )}
      {adding && <AddAssignment occurrence={o} onClose={() => setAdding(false)} />}
    </>
  );
}

function ensureDemoSchedule(d: JuntaData, month: string): JuntaData {
  if (d.schedules.some((s) => s.month === month)) return d;
  return {
    ...d,
    schedules: [
      ...d.schedules,
      {
        id: crypto.randomUUID(),
        month,
        status: "draft",
        public_enabled: false,
        public_token: "",
        created_at: new Date().toISOString(),
      },
    ],
  };
}

/** Adds a person (or an open vaga) to one culto on one day. */
function AddAssignment({
  occurrence: o,
  onClose,
}: {
  occurrence: Occurrence;
  onClose: () => void;
}) {
  const { data, act } = useJunta();
  const serviceFunctions = data.functions.filter((f) => (o.service.demands[f.id] ?? 0) > 0);
  const [functionId, setFunctionId] = useState(
    serviceFunctions[0]?.id ?? data.functions[0]?.id ?? "",
  );
  const [memberId, setMemberId] = useState("");
  const [duties, setDuties] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const already = new Set(o.list.map((a) => a.member_id));
  const eligible = data.members.filter(
    (m) => m.active && m.function_ids.includes(functionId) && !already.has(m.id),
  );
  const others = data.members.filter((m) => !eligible.includes(m) && !already.has(m.id));
  const candidate = data.members.find((m) => m.id === memberId);
  const warnings = candidate
    ? assignmentWarnings(candidate, o.date, functionId, {
        assignments: data.assignments,
        availability: data.availability,
      })
    : [];

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!functionId) return;
    setBusy(true);
    const member_id = memberId || null;
    const month = o.date.slice(0, 7);
    const ok = await act(
      () =>
        addAssignment({
          data: {
            service_id: o.service.id,
            date: o.date,
            function_id: functionId,
            member_id,
            duties,
          },
        }),
      member_id ? "Pessoa adicionada à escala." : "Vaga em aberto adicionada.",
      (d) => {
        const next = ensureDemoSchedule(d, month);
        const scheduleId = next.schedules.find((s) => s.month === month)!.id;
        const same = (a: Assignment) =>
          a.schedule_id === scheduleId && a.service_id === o.service.id && a.date === o.date;
        return {
          ...next,
          assignments: [
            ...next.assignments.map((a) =>
              same(a) && member_id
                ? { ...a, duties: a.duties.filter((x) => !duties.includes(x)) }
                : a,
            ),
            {
              id: crypto.randomUUID(),
              schedule_id: scheduleId,
              service_id: o.service.id,
              date: o.date,
              function_id: functionId,
              member_id,
              warning: warnings.join("; ") || null,
              duties: member_id ? duties : [],
            },
          ],
        };
      },
    );
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title="Adicionar à escala"
      description={`${o.service.name} · ${dateLabel(o.date, { weekday: "long", day: "numeric", month: "long" })}`}
      open
      onClose={onClose}
    >
      <form onSubmit={save}>
        {(serviceFunctions.length > 1 || !serviceFunctions.length) && (
          <Field label="Função">
            <Select value={functionId} onChange={(e) => setFunctionId(e.target.value)}>
              {(serviceFunctions.length ? serviceFunctions : data.functions).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Quem vai servir">
          <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Deixar como vaga em aberto</option>
            <optgroup label="Habilitados para a função">
              {eligible.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </optgroup>
            {others.length > 0 && (
              <optgroup label="Outros">
                {others.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
        </Field>
        {memberId && o.service.duties.length > 0 && (
          <div className="mb-4">
            <div className="field mb-2">Responsabilidades</div>
            {o.service.duties.map((d) => (
              <label key={d.id} className="form-check">
                <input
                  type="checkbox"
                  checked={duties.includes(d.id)}
                  onChange={(e) =>
                    setDuties((l) =>
                      e.target.checked ? [...l, d.id] : l.filter((x) => x !== d.id),
                    )
                  }
                />
                {d.name}
                {d.optional && <span className="help-text">(quando houver)</span>}
              </label>
            ))}
          </div>
        )}
        {warnings.length > 0 && (
          <div className="auth-message bg-warning-soft text-warning">
            <TriangleAlert size={15} className="inline mr-1" />
            Atenção: {warnings.join(" · ")}. Você pode adicionar mesmo assim.
          </div>
        )}
        <Submit
          busy={busy}
          label={warnings.length ? "Adicionar mesmo assim" : "Adicionar"}
          onCancel={onClose}
        />
      </form>
    </Modal>
  );
}

function EditAssignment({ assignment, onClose }: { assignment: Assignment; onClose: () => void }) {
  const { data, act } = useJunta();
  const [memberId, setMemberId] = useState(assignment.member_id ?? "");
  const [duties, setDuties] = useState<string[]>(assignment.duties ?? []);
  const [busy, setBusy] = useState(false);
  const serviceDuties = data.services.find((s) => s.id === assignment.service_id)?.duties ?? [];
  const siblings = data.assignments.filter(
    (a) =>
      a.id !== assignment.id &&
      a.schedule_id === assignment.schedule_id &&
      a.service_id === assignment.service_id &&
      a.date === assignment.date,
  );
  const candidate = data.members.find((m) => m.id === memberId);
  const warnings = candidate
    ? assignmentWarnings(candidate, assignment.date, assignment.function_id, {
        assignments: data.assignments,
        availability: data.availability,
        assignmentId: assignment.id,
      })
    : [];
  const eligible = data.members.filter(
    (m) => m.active && m.function_ids.includes(assignment.function_id),
  );
  const others = data.members.filter((m) => !eligible.includes(m));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const member_id = memberId || null;
    const ok = await act(
      () => changeAssignment({ data: { id: assignment.id, member_id, confirmed: true, duties } }),
      "Escala atualizada.",
      (d) => ({
        ...d,
        assignments: d.assignments.map((a) =>
          a.id === assignment.id
            ? {
                ...a,
                member_id,
                warning: warnings.join("; ") || null,
                duties: member_id ? duties : [],
              }
            : siblings.some((x) => x.id === a.id) && member_id
              ? { ...a, duties: (a.duties ?? []).filter((d) => !duties.includes(d)) }
              : a,
        ),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title="Editar vaga"
      description={`${data.functions.find((f) => f.id === assignment.function_id)?.name} · ${dateLabel(assignment.date, { weekday: "long", day: "numeric", month: "long" })}`}
      open
      onClose={onClose}
    >
      <form onSubmit={save}>
        <Field label="Quem vai servir">
          <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Deixar vaga em aberto</option>
            <optgroup label="Habilitados para a função">
              {eligible.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </optgroup>
            {others.length > 0 && (
              <optgroup label="Outros">
                {others.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
        </Field>
        {serviceDuties.length > 0 && memberId && (
          <div className="mb-4">
            <div className="field mb-2">Responsabilidades neste dia</div>
            {serviceDuties.map((d) => {
              const holder = siblings.find((x) => (x.duties ?? []).includes(d.id));
              const holderName = data.members.find((m) => m.id === holder?.member_id)?.name;
              return (
                <label key={d.id} className="form-check">
                  <input
                    type="checkbox"
                    checked={duties.includes(d.id)}
                    onChange={(e) =>
                      setDuties((list) =>
                        e.target.checked ? [...list, d.id] : list.filter((x) => x !== d.id),
                      )
                    }
                  />
                  {d.name}
                  {d.optional && <span className="help-text">(quando houver)</span>}
                  {holderName && !duties.includes(d.id) && (
                    <span className="help-text">· hoje com {holderName}</span>
                  )}
                </label>
              );
            })}
          </div>
        )}
        {warnings.length > 0 && (
          <div className="auth-message bg-warning-soft text-warning">
            <TriangleAlert size={15} className="inline mr-1" />
            Atenção: {warnings.join(" · ")}. Você pode salvar mesmo assim.
          </div>
        )}
        <Submit
          busy={busy}
          label={warnings.length ? "Salvar mesmo assim" : "Salvar"}
          onCancel={onClose}
        />
      </form>
    </Modal>
  );
}

function ViewSwitch({ view, onChange }: { view: EscalaView; onChange: (v: EscalaView) => void }) {
  const options: [EscalaView, string, typeof List][] = [
    ["list", "Lista", List],
    ["events", "Eventos", Church],
    ["calendar", "Calendário", CalendarDays],
  ];
  return (
    <div className="segmented">
      {options.map(([v, label, Icon]) => (
        <Button
          key={v}
          variant="ghost"
          size="sm"
          className={view === v ? "selected" : ""}
          onClick={() => onChange(v)}
        >
          <Icon />
          {label}
        </Button>
      ))}
    </div>
  );
}

/** The month as anyone with the public link sees it: the same views, read-only. */
function PublicScheduleBody({
  month,
  view,
  onView,
}: {
  month: string;
  view: EscalaView;
  onView: (v: EscalaView) => void;
}) {
  const { data } = useJunta();
  const today = localDate();
  const schedule = data.schedules[0];
  const items = data.assignments;
  const service = (id: string) => data.services.find((s) => s.id === id);
  const groups = [...items]
    .sort(
      (x, y) =>
        x.date.localeCompare(y.date) ||
        (service(x.service_id)?.time ?? "").localeCompare(service(y.service_id)?.time ?? ""),
    )
    .reduce((map, a) => {
      const key = `${a.date}|${a.service_id}`;
      map.set(key, [...(map.get(key) ?? []), a]);
      return map;
    }, new Map<string, Assignment[]>());
  return (
    <>
      <div className="filter-bar">
        <MonthSummary month={month} items={items} hasSchedule />
        <ViewSwitch view={view} onChange={onView} />
      </div>
      {view === "events" ? (
        <EventsView
          month={month}
          items={items}
          myId={undefined}
          today={today}
          hasSchedule={Boolean(schedule)}
          onEdit={() => {}}
        />
      ) : view === "calendar" ? (
        <MonthCalendar
          month={month}
          items={items}
          myId={undefined}
          today={today}
          hasSchedule={Boolean(schedule)}
          onEdit={() => {}}
        />
      ) : (
        [...groups.entries()].map(([key, list]) => {
          const s = service(list[0]!.service_id);
          return (
            <section className="service-list-group" key={key}>
              <div className="service-list-heading">
                <div>
                  <h3 className="font-bold first-cap">
                    {dateLabel(list[0]!.date, { weekday: "long", day: "numeric", month: "long" })}
                  </h3>
                  <div className="meta-line">
                    <Clock />
                    {s?.time} · {s?.name}
                  </div>
                </div>
                {list[0]!.date === today && <Tag>Hoje</Tag>}
              </div>
              {list.map((a, i) => {
                const m = data.members.find((x) => x.id === a.member_id);
                const duties = (s?.duties ?? [])
                  .filter((d) => a.duties.includes(d.id))
                  .map((d) => d.name);
                return (
                  <div className="assignment-row" key={a.id}>
                    <div className="assigned-name">
                      {m ? (
                        <Avatar name={m.name} variant={i} photo={null} />
                      ) : (
                        <span className="alert-symbol danger">
                          <TriangleAlert size={16} />
                        </span>
                      )}
                      <div>
                        <div>{m?.name ?? "Vaga em aberto"}</div>
                        <small>{data.functions.find((f) => f.id === a.function_id)?.name}</small>
                        {duties.length > 0 && (
                          <div className="mt-1">
                            <Tag tone="info">
                              <DutyLabel names={[duties.join(", ")]} />
                            </Tag>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })
      )}
    </>
  );
}

export function PublicSchedule({
  escala,
  month,
  view,
  onView,
}: {
  escala: PublicEscala;
  month: string;
  view: EscalaView;
  onView: (v: EscalaView) => void;
}) {
  const initial: JuntaData = {
    userId: "",
    admin: false,
    demo: false,
    church: { id: "", name: "", address: "" },
    church_count: 0,
    admin_emails: [],
    profile: { id: "", name: "", email: "", phone: "", photo_url: null, created_at: "" },
    ...escala,
    availability: [],
    maintenance: [],
    assets: [],
    notifications: [],
    swaps: [],
    families: [],
    visits: [],
    food_moves: [],
    food_categories: [],
    meetings: [],
    foods: [],
    basket_types: [],
    baskets: [],
    ministries: [],
    volunteers: [],
    rosters: [],
    roster_views: [],
  };
  return (
    <JuntaProvider initial={initial}>
      <PublicScheduleBody month={month} view={view} onView={onView} />
    </JuntaProvider>
  );
}
