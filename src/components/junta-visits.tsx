import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BellRing,
  BookOpen,
  ChevronDown,
  CalendarCheck,
  CheckCircle2,
  HeartHandshake,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Undo2,
  MoreHorizontal,
} from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useJunta } from "./junta-context";
import { Avatar, Empty, Field, LevelTag, Modal, PhoneInput, Submit } from "./junta-common";
import {
  addDays,
  dateLabel,
  findMe,
  localDate,
  sundayOf,
  visitStatusLabel,
  visitWeekLabel,
  weekLabel,
  type Family,
  type JuntaData,
  type Visit,
} from "@/lib/junta-types";
import {
  deleteFamily,
  deleteVisit,
  remindVisit,
  saveFamily,
  saveVisit,
  scheduleVisit,
  setVisitStatus,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm } from "@/lib/confirm";
import { showFormHint } from "@/lib/form-hint";

/** Who may schedule a visit or mark it done: an admin or one of its diáconos. */
function canHandleVisit(data: JuntaData, v: Visit) {
  const me = findMe(data);
  return data.admin || Boolean(me && v.member_ids.includes(me.id));
}

/** "qui, 10 de dez · 19:30" for scheduled visits, "Semana de 14–20 de dezembro" otherwise. */
function visitWhen(v: Visit) {
  return v.date
    ? `${dateLabel(v.date, { weekday: "short", day: "numeric", month: "short" }).replaceAll(".", "")} · ${v.time ?? ""}`
    : `Semana de ${visitWeekLabel(v.week_start)}`;
}

export function Visits() {
  const { data } = useJunta();
  const navigate = useNavigate();
  const [visitForm, setVisitForm] = useState<Visit | { family_id?: string; week?: string } | null>(
    null,
  );
  // From Famílias: /visitacao?familia=<id> opens the plan form on that family.
  const linked = useRouterState({
    select: (s) => (s.location.search as Record<string, unknown>)["familia"],
  });
  useEffect(() => {
    if (typeof linked === "string" && data.admin && data.families.some((f) => f.id === linked)) {
      setVisitForm({ family_id: linked });
      void navigate({ href: window.location.pathname, replace: true, resetScroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Visitação</h1>
          <p className="heading-subtitle">Famílias para visitar e quem vai a cada uma</p>
        </div>
        {data.admin && (
          <div className="heading-actions">
            <Button onClick={() => setVisitForm({})} disabled={!data.families.length}>
              <Plus />
              Planejar visita
            </Button>
          </div>
        )}
      </div>

      <VisitWeeks onEdit={setVisitForm} onPlan={(week) => setVisitForm({ week })} />

      {visitForm && (
        <VisitForm
          visit={"id" in visitForm ? visitForm : null}
          familyId={"id" in visitForm ? null : (visitForm.family_id ?? null)}
          week={"id" in visitForm ? null : (visitForm.week ?? null)}
          onClose={() => setVisitForm(null)}
        />
      )}
    </>
  );
}

/** "13–19 de dezembro", or "27 dez – 2 jan" when the week spans two months: one line. */
function rowLabel(start: string) {
  const end = addDays(start, 6);
  if (start.slice(5, 7) === end.slice(5, 7)) return weekLabel(start);
  const short = (d: string) =>
    `${Number(d.slice(8))} ${dateLabel(d, { month: "short" }).replace(".", "")}`;
  return `${short(start)} – ${short(end)}`;
}

/** The year's weeks, Sunday to Saturday: week 1 is the one that holds 1 January. */
function yearWeeks(year: number) {
  const weeks: string[] = [];
  for (let w = sundayOf(`${year}-01-01`); w <= `${year}-12-31`; w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

/**
 * The year as a list of weeks, this week on top: each row has its seven days with the
 * confirmed visits on their day, and the visits still to confirm in a strip of their own.
 */
function VisitWeeks({
  onEdit,
  onPlan,
}: {
  onEdit: (v: Visit) => void;
  onPlan: (week: string) => void;
}) {
  const { data } = useJunta();
  const today = localDate();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [past, setPast] = useState(false);
  const [scheduling, setScheduling] = useState<Visit | null>(null);
  if (!data.families.length)
    return (
      <Empty title="Nenhuma família cadastrada">
        As famílias ficam na página Famílias, a mesma das Assistências. Cadastre-as lá e depois
        planeje as visitas aqui.
        <br />
        <Button className="mt-4" variant="outline" asChild>
          <Link to={data.demo ? "/demo/familias" : "/familias"}>Ir para Famílias</Link>
        </Button>
      </Empty>
    );

  const current = sundayOf(today);
  const all = yearWeeks(year);
  const weeks = year === thisYear && !past ? all.filter((w) => w >= current) : all;
  // A visit still to confirm whose week has gone by stays on this week, so it is not lost.
  const rowOf = (v: Visit) => {
    if (v.status !== "pending") return sundayOf(v.date ?? v.week_start);
    const w = sundayOf(v.week_start);
    return w < current ? current : w;
  };
  const byRow = new Map<string, Visit[]>();
  for (const v of data.visits) {
    const w = rowOf(v);
    byRow.set(w, [...(byRow.get(w) ?? []), v]);
  }
  const sorted = (list: Visit[]) =>
    [...list].sort(
      (a, b) =>
        (a.date ?? "").localeCompare(b.date ?? "") || (a.time ?? "").localeCompare(b.time ?? ""),
    );

  return (
    <>
      <div className="filter-bar wk-toolbar">
        <div className="segmented">
          {[thisYear, thisYear + 1].map((y) => (
            <Button
              key={y}
              variant="ghost"
              size="sm"
              className={year === y ? "selected" : ""}
              onClick={() => setYear(y)}
            >
              {y}
            </Button>
          ))}
        </div>
        {year === thisYear && (
          <Button variant="ghost" size="sm" onClick={() => setPast(!past)}>
            {past ? "Começar nesta semana" : "Ver semanas anteriores"}
          </Button>
        )}
        <span className="wk-legend">
          <span className="scheduled">Confirmada</span>
          <span className="pending">A confirmar</span>
          <span className="done">Realizada</span>
        </span>
      </div>

      <div className="wk-list">
        {weeks.map((w) => {
          const list = byRow.get(w) ?? [];
          const pending = list.filter((v) => v.status === "pending");
          const days = Array.from({ length: 7 }, (_, i) => addDays(w, i));
          return (
            <section key={w} className={`wk-row ${w === current ? "current" : ""}`}>
              <div className="wk-head">
                <strong>Semana {weekNumber(w)}</strong>
                <small>{rowLabel(w)}</small>
                {w === current && <span className="wk-now">Esta semana</span>}
                {data.admin && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="wk-add"
                    title="Planejar visita nesta semana"
                    aria-label={`Planejar visita na semana ${weekNumber(w)}`}
                    onClick={() => onPlan(addDays(w, 1))}
                  >
                    <Plus />
                  </Button>
                )}
              </div>
              <div className="wk-body">
                {!list.length && <span className="wk-none">Sem visitas</span>}
                {pending.length > 0 && (
                  <div className="wk-pending">
                    <span className="wk-pending-label">A confirmar</span>
                    {pending.map((v) => (
                      <VisitChip key={v.id} v={v} onEdit={onEdit} onSchedule={setScheduling} />
                    ))}
                  </div>
                )}
                <div className="wk-days">
                  {days.map((d) => {
                    const visits = sorted(
                      list.filter((v) => v.status !== "pending" && v.date === d),
                    );
                    return (
                      <div
                        key={d}
                        className={`wk-day ${d === today ? "today" : ""} ${d < today ? "past" : ""} ${visits.length ? "" : "free"}`}
                      >
                        <span className="wk-date">
                          {dateLabel(d, { weekday: "short" }).replace(".", "")}
                          <b>{Number(d.slice(8))}</b>
                        </span>
                        {visits.map((v) => (
                          <VisitChip key={v.id} v={v} onEdit={onEdit} onSchedule={setScheduling} />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      {scheduling && <ScheduleForm visit={scheduling} onClose={() => setScheduling(null)} />}
    </>
  );
}

/** One visit in the week grid: the family, the time and who goes; its actions open from it. */
function VisitChip({
  v,
  onEdit,
  onSchedule,
}: {
  v: Visit;
  onEdit: (v: Visit) => void;
  onSchedule: (v: Visit) => void;
}) {
  const { data, act } = useJunta();
  const family = data.families.find((f) => f.id === v.family_id);
  const me = findMe(data);
  const mine = Boolean(me && v.member_ids.includes(me.id));
  const can = canHandleVisit(data, v);

  const status = (status: Visit["status"], message: string) =>
    act(
      () => setVisitStatus({ data: { id: v.id, status } }),
      message,
      (d) => ({
        ...d,
        visits: d.visits.map((x) =>
          x.id === v.id
            ? status === "pending"
              ? { ...x, status, date: null, time: null }
              : { ...x, status }
            : x,
        ),
      }),
    );
  const remind = () =>
    act(
      () => remindVisit({ data: { id: v.id } }),
      v.status === "pending"
        ? "Os diáconos receberam um aviso para confirmar a visita."
        : "Os diáconos receberam um lembrete da visita.",
      (d) => d,
    );
  const remove = () =>
    void askConfirm(`Excluir a visita à ${family?.name ?? "família"}?`).then(
      (ok) =>
        ok &&
        act(
          () => deleteVisit({ data: { id: v.id } }),
          "Visita excluída.",
          (d) => ({ ...d, visits: d.visits.filter((x) => x.id !== v.id) }),
        ),
    );

  const body = (
    <>
      <span className="wk-chip-head">
        <strong>{family?.name ?? "Família removida"}</strong>
        {v.time && v.status !== "pending" && <small>{v.time}</small>}
      </span>
      <span className="wk-chip-people">
        {v.member_ids.map((id) => {
          const index = data.members.findIndex((m) => m.id === id);
          const m = data.members[index];
          if (!m) return null;
          return (
            <span key={id} className={me?.id === id ? "me" : ""}>
              <Avatar name={m.name} variant={index} photo={m.photo_url} />
              {me?.id === id ? "Você" : m.name.trim().split(" ")[0]}
              {v.devotional_id === id && (
                <BookOpen size={12} className="devotional-mark" aria-label="leva o devocional" />
              )}
            </span>
          );
        })}
      </span>
    </>
  );
  const className = `wk-chip ${v.status} ${mine ? "mine" : ""}`;
  if (!can) return <div className={className}>{body}</div>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={className}>
          {body}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="wk-menu">
        <DropdownMenuLabel>
          {family?.name ?? "Visita"}
          <small>
            {visitWhen(v)} · {visitStatusLabel[v.status]}
          </small>
          {family?.address && <small>{family.address}</small>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {v.status === "pending" && (
          <DropdownMenuItem onSelect={() => onSchedule(v)}>
            <CalendarCheck />
            Agendar o dia
          </DropdownMenuItem>
        )}
        {v.status === "scheduled" && (
          <DropdownMenuItem onSelect={() => void status("done", "Visita marcada como realizada.")}>
            <CheckCircle2 />
            Marcar como realizada
          </DropdownMenuItem>
        )}
        {v.status !== "done" && (
          <DropdownMenuItem onSelect={() => void remind()}>
            <BellRing />
            Relembrar visita
          </DropdownMenuItem>
        )}
        {v.status !== "pending" && (
          <DropdownMenuItem onSelect={() => onSchedule(v)}>
            <CalendarCheck />
            {v.status === "done" ? "Mudar dia" : "Reagendar"}
          </DropdownMenuItem>
        )}
        {v.status !== "pending" && (
          <DropdownMenuItem
            onSelect={() => void status("pending", "A visita voltou para a confirmar.")}
          >
            <Undo2 />
            Voltar para a confirmar
          </DropdownMenuItem>
        )}
        {data.admin && (
          <DropdownMenuItem onSelect={() => onEdit(v)}>
            <Pencil />
            Editar semana e diáconos
          </DropdownMenuItem>
        )}
        {data.admin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => void remove()}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 />
              Excluir visita
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Semana 51": the week's number, counted from the week of 1 January. */
function weekNumber(sunday: string) {
  // The week that holds 1 January is week 1 of the new year.
  return yearWeeks(Number(addDays(sunday, 6).slice(0, 4))).indexOf(sunday) + 1;
}
/** The first day of the month `n` months after `date`'s. */
function monthsAhead(date: string, n: number) {
  const d = new Date(`${date.slice(0, 7)}-15T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return `${localDate(d).slice(0, 7)}-01`;
}

/**
 * Picks the week of a visit: every week from this one on, with its number and dates, two
 * months at a time. The value is the week's Monday (how visits store it).
 */
function WeekPick({ defaultValue }: { defaultValue: string }) {
  const { data } = useJunta();
  const current = sundayOf(localDate());
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) list.current?.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const [months, setMonths] = useState(() => {
    // Enough months to show the chosen week.
    let n = 2;
    while (sundayOf(defaultValue) >= monthsAhead(current, n)) n += 2;
    return n;
  });
  const end = monthsAhead(current, months);
  const weeks: string[] = [];
  for (let w = current; w < end; w = addDays(w, 7)) weeks.push(w);
  const chosen = sundayOf(value);
  if (chosen < current) weeks.unshift(chosen);
  const count = (w: string) =>
    data.visits.filter((v) => (v.date ? sundayOf(v.date) : sundayOf(v.week_start)) === w).length;

  let lastMonth = "";
  return (
    <div className="week-pick">
      {!open && (
        <button type="button" className="week-pick-field" onClick={() => setOpen(true)}>
          <strong>Semana {weekNumber(chosen)}</strong>
          <span>{rowLabel(chosen)}</span>
          {chosen === current && <em className="wk-now">Esta semana</em>}
          <ChevronDown size={16} />
        </button>
      )}
      <input type="hidden" name="week" value={value} />
      <div
        className="week-pick-list"
        role="radiogroup"
        aria-label="Semana"
        hidden={!open}
        ref={list}
      >
        {weeks.map((w) => {
          const month = w < current ? "" : addDays(w, 3).slice(0, 7);
          const head =
            month && month !== lastMonth
              ? dateLabel(`${month}-15`, { month: "long", year: "numeric" })
              : null;
          if (month) lastMonth = month;
          const n = count(w);
          const monday = addDays(w, 1);
          return (
            <div key={w}>
              {head && <div className="week-pick-month">{head}</div>}
              <button
                type="button"
                role="radio"
                aria-checked={chosen === w}
                className={`week-pick-item ${chosen === w ? "selected" : ""}`}
                onClick={() => {
                  setValue(monday);
                  setOpen(false);
                }}
              >
                <strong>Semana {weekNumber(w)}</strong>
                <span>{rowLabel(w)}</span>
                {w === current && <em className="wk-now">Esta semana</em>}
                {n > 0 && (
                  <small>
                    {n} {n === 1 ? "visita" : "visitas"}
                  </small>
                )}
              </button>
            </div>
          );
        })}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="week-pick-more"
          onClick={() => setMonths(months + 2)}
        >
          <Plus />
          Carregar mais 2 meses
        </Button>
      </div>
    </div>
  );
}

function VisitForm({
  visit,
  familyId,
  week,
  onClose,
}: {
  visit: Visit | null;
  familyId: string | null;
  week: string | null;
  onClose: () => void;
}) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  const deacons = data.members.filter((m) => m.active);
  const [picked, setPicked] = useState<string[]>(visit?.member_ids ?? []);
  const [devotional, setDevotional] = useState<string | null>(visit?.devotional_id ?? null);
  function toggle(id: string, on: boolean) {
    const next = on ? [...picked, id] : picked.filter((x) => x !== id);
    setPicked(next);
    // The devotional goes with someone who is going: the first one picked, until changed.
    if (!on && devotional === id) setDevotional(next[0] ?? null);
    if (on && !devotional) setDevotional(id);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      family_id: String(f.get("family")),
      week_start: String(f.get("week")),
      member_ids: picked,
      devotional_id: devotional ?? "",
      notes: String(f.get("notes")).trim(),
    };
    const list = e.currentTarget.querySelector(".visit-pick");
    if (!values.member_ids.length) {
      showFormHint(list, "Escolha pelo menos um diácono.");
      return;
    }
    if (!values.member_ids.includes(values.devotional_id)) {
      showFormHint(list, "Escolha quem leva o devocional.");
      return;
    }
    setBusy(true);
    const ok = await act(
      () => saveVisit({ data: { ...values, ...(visit ? { id: visit.id } : {}) } }),
      visit ? "Visita atualizada." : "Visita planejada.",
      (d) => ({
        ...d,
        visits: visit
          ? d.visits.map((x) => (x.id === visit.id ? { ...x, ...values } : x))
          : [
              ...d.visits,
              {
                ...values,
                id: crypto.randomUUID(),
                status: "pending" as const,
                date: null,
                time: null,
                created_at: new Date().toISOString(),
              },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal
      title={visit ? "Editar visita" : "Planejar visita"}
      description="Escolha a semana e os diáconos. Eles combinam o dia com a família e agendam no app."
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Família">
          <Select name="family" required defaultValue={visit?.family_id ?? familyId ?? ""}>
            <option value="" disabled>
              Escolha a família
            </option>
            {data.families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="field">Semana</div>
        <WeekPick defaultValue={visit?.week_start ?? week ?? addDays(sundayOf(localDate()), 8)} />
        <div className="field">Diáconos responsáveis e devocional</div>
        <div className="visit-pick">
          {deacons.map((m, i) => {
            const on = picked.includes(m.id);
            return (
              <div className={`visit-pick-row ${on ? "on" : ""}`} key={m.id}>
                <label className="form-check">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => toggle(m.id, e.currentTarget.checked)}
                  />
                  <Avatar name={m.name} variant={i} photo={m.photo_url} />
                  {m.name}
                  <LevelTag level={m.level} />
                </label>
                {on && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={devotional === m.id}
                    className={`devotional-pick ${devotional === m.id ? "selected" : ""}`}
                    onClick={() => setDevotional(m.id)}
                  >
                    <BookOpen size={13} />
                    {devotional === m.id ? "Leva o devocional" : "Devocional"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <Field label="Observações (opcional)">
          <textarea
            name="notes"
            maxLength={500}
            rows={2}
            defaultValue={visit?.notes}
            placeholder="Ex.: levar uma lembrança"
          />
        </Field>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

export function ScheduleForm({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  const family = data.families.find((f) => f.id === visit.family_id);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = String(f.get("date"));
    const time = String(f.get("time"));
    setBusy(true);
    const ok = await act(
      () => scheduleVisit({ data: { id: visit.id, date, time } }),
      "Visita agendada.",
      (d) => ({
        ...d,
        visits: d.visits.map((x) =>
          x.id === visit.id ? { ...x, status: "scheduled", date, time } : x,
        ),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal
      title={`Agendar visita · ${family?.name ?? "Família"}`}
      description={`Semana de ${visitWeekLabel(visit.week_start)}`}
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        {family && (family.address || family.phone) && (
          <p className="help-text mb-4">
            {[family.address, family.phone].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dia">
            <input name="date" type="date" required defaultValue={visit.date ?? visit.week_start} />
          </Field>
          <Field label="Horário">
            <input name="time" type="time" required defaultValue={visit.time ?? "19:00"} />
          </Field>
        </div>
        <Submit busy={busy} label="Agendar" onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** A visit as an agenda entry: "Visita · Família X", the time and who goes. */
export function VisitEvent({
  v,
  className,
  showDate = false,
  onOpen,
}: {
  v: Visit;
  className: string;
  showDate?: boolean;
  onOpen: (v: Visit) => void;
}) {
  const { data } = useJunta();
  const me = findMe(data);
  const family = data.families.find((f) => f.id === v.family_id);
  return (
    <button type="button" className={`${className} visit ${v.status}`} onClick={() => onOpen(v)}>
      <span className="cal-event-head">
        <span className="cal-event-title">
          <HeartHandshake size={13} />
          {family?.name ?? "Visita"}
        </span>
        <span className="cal-event-time">
          {showDate && v.date
            ? `${dateLabel(v.date, { weekday: "short", day: "numeric" }).replace(".", "")} · `
            : ""}
          {v.time}
        </span>
      </span>
      <span className="cal-event-people">
        {v.member_ids.map((id) => {
          const index = data.members.findIndex((m) => m.id === id);
          const m = data.members[index];
          if (!m) return null;
          return (
            <span key={id} className={`cal-person ${me?.id === id ? "me" : ""}`}>
              <Avatar name={m.name} variant={index} photo={m.photo_url} />
              <span className="cal-person-name">
                {me?.id === id ? "Você" : m.name.trim().split(" ")[0]}
              </span>
              <LevelTag level={m.level} short />
            </span>
          );
        })}
      </span>
    </button>
  );
}

/** Details of one visit: the family, where and when, who goes. */
export function VisitDetails({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { data } = useJunta();
  const v = data.visits.find((x) => x.id === visit.id) ?? visit;
  const family = data.families.find((f) => f.id === v.family_id);
  const me = findMe(data);
  return (
    <Modal
      title={`Visita · ${family?.name ?? "Família"}`}
      description={`${visitWhen(v)} · ${visitStatusLabel[v.status]}`}
      open
      onClose={onClose}
    >
      <dl className="visit-details">
        {family?.address && (
          <>
            <dt>Morada</dt>
            <dd>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(family.address)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin size={14} />
                {family.address}
              </a>
            </dd>
          </>
        )}
        {family?.phone && (
          <>
            <dt>Telefone</dt>
            <dd>
              <a href={`tel:${family.phone.replace(/\s/g, "")}`}>
                <Phone size={14} />
                {family.phone}
              </a>
            </dd>
          </>
        )}
        <dt>Diáconos</dt>
        <dd className="visit-people">
          {v.member_ids.map((id) => {
            const index = data.members.findIndex((m) => m.id === id);
            const m = data.members[index];
            if (!m) return null;
            return (
              <span key={id} className={`visit-person ${me?.id === id ? "me" : ""}`}>
                <Avatar name={m.name} variant={index} photo={m.photo_url} />
                {m.name}
                <LevelTag level={m.level} short />
                {v.devotional_id === id && (
                  <span className="devotional-tag">
                    <BookOpen size={12} />
                    Devocional
                  </span>
                )}
              </span>
            );
          })}
        </dd>
        {(v.notes || family?.notes) && (
          <>
            <dt>Observações</dt>
            <dd>{[v.notes, family?.notes].filter(Boolean).join(" · ")}</dd>
          </>
        )}
      </dl>
      <div className="dialog-submit">
        <Button variant="outline" asChild>
          <Link to={data.demo ? "/demo/visitacao" : "/visitacao"}>Abrir Visitação</Link>
        </Button>
      </div>
    </Modal>
  );
}

/** Início: the visits of the logged diácono, pending ones with a call to schedule. */
export function MyVisits() {
  const { data } = useJunta();
  const [scheduling, setScheduling] = useState<Visit | null>(null);
  const [open, setOpen] = useState<Visit | null>(null);
  const me = findMe(data);
  if (!me) return null;
  const today = localDate();
  const mine = data.visits
    .filter(
      (v) =>
        v.member_ids.includes(me.id) &&
        (v.status === "pending" || (v.status === "scheduled" && (v.date ?? "") >= today)),
    )
    .sort((a, b) =>
      `${a.date ?? a.week_start}${a.time ?? ""}`.localeCompare(
        `${b.date ?? b.week_start}${b.time ?? ""}`,
      ),
    );
  return (
    <section className="mt-8">
      <div className="section-heading">
        <h2>
          <HeartHandshake />
          Minhas visitas
        </h2>
        <Button variant="link" asChild className="px-0">
          <Link to={data.demo ? "/demo/visitacao" : "/visitacao"}>Ver todas</Link>
        </Button>
      </div>
      {mine.length ? (
        mine.map((v) => {
          const family = data.families.find((f) => f.id === v.family_id);
          const partners = v.member_ids
            .filter((id) => id !== me.id)
            .map((id) => data.members.find((m) => m.id === id)?.name.split(" ")[0])
            .filter(Boolean);
          return (
            <div className={`my-visit ${v.status}`} key={v.id}>
              <button type="button" className="my-visit-body" onClick={() => setOpen(v)}>
                <strong>{family?.name ?? "Família"}</strong>
                <small className="first-cap">
                  {visitWhen(v)}
                  {partners.length ? ` · com ${partners.join(" e ")}` : ""}
                </small>
              </button>
              {v.status === "pending" ? (
                <Button size="sm" onClick={() => setScheduling(v)}>
                  <CalendarCheck />
                  Agendar
                </Button>
              ) : (
                <span className="visit-status scheduled">Agendada</span>
              )}
            </div>
          );
        })
      ) : (
        <Empty title="Nenhuma visita sua por enquanto">
          Quando você for escolhido para uma visita, ela aparece aqui
        </Empty>
      )}
      {scheduling && <ScheduleForm visit={scheduling} onClose={() => setScheduling(null)} />}
      {open && <VisitDetails visit={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
