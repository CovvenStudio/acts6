import { useState, type FormEvent } from "react";
import {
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
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  visitStatusLabel,
  weekLabel,
  weekStart,
  type Family,
  type JuntaData,
  type Visit,
} from "@/lib/junta-types";
import {
  deleteFamily,
  deleteVisit,
  saveFamily,
  saveVisit,
  scheduleVisit,
  setVisitStatus,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm } from "@/lib/confirm";

type Tab = "visits" | "families";

/** Who may schedule a visit or mark it done: an admin or one of its diáconos. */
function canHandleVisit(data: JuntaData, v: Visit) {
  const me = findMe(data);
  return data.admin || Boolean(me && v.member_ids.includes(me.id));
}

/** "qui, 10 de dez · 19:30" for scheduled visits, "Semana de 14–20 de dezembro" otherwise. */
function visitWhen(v: Visit) {
  return v.date
    ? `${dateLabel(v.date, { weekday: "short", day: "numeric", month: "short" }).replaceAll(".", "")} · ${v.time ?? ""}`
    : `Semana de ${weekLabel(v.week_start)}`;
}

export function Visits() {
  const { data } = useJunta();
  const [tab, setTab] = useState<Tab>("visits");
  const [familyForm, setFamilyForm] = useState<Family | "new" | null>(null);
  const [visitForm, setVisitForm] = useState<Visit | { family_id: string } | "new" | null>(null);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Visitação</h1>
          <p className="heading-subtitle">Famílias para visitar e quem vai a cada uma</p>
        </div>
        {data.admin && (
          <div className="heading-actions">
            {tab === "families" ? (
              <Button onClick={() => setFamilyForm("new")}>
                <Plus />
                Nova família
              </Button>
            ) : (
              <Button onClick={() => setVisitForm("new")} disabled={!data.families.length}>
                <Plus />
                Planejar visita
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="filter-bar">
        <div className="segmented">
          {(
            [
              ["visits", `Visitas`],
              ["families", `Famílias (${data.families.length})`],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              className={tab === id ? "selected" : ""}
              onClick={() => setTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {tab === "visits" ? (
        <VisitList onEdit={setVisitForm} onNewFamily={() => setTab("families")} />
      ) : (
        <FamilyList
          onEdit={setFamilyForm}
          onPlan={(family_id) => {
            setTab("visits");
            setVisitForm({ family_id });
          }}
        />
      )}

      {familyForm && (
        <FamilyForm
          family={familyForm === "new" ? null : familyForm}
          onClose={() => setFamilyForm(null)}
        />
      )}
      {visitForm && (
        <VisitForm
          visit={visitForm === "new" || !("id" in visitForm) ? null : visitForm}
          familyId={visitForm !== "new" && !("id" in visitForm) ? visitForm.family_id : null}
          onClose={() => setVisitForm(null)}
        />
      )}
    </>
  );
}

function VisitList({
  onEdit,
  onNewFamily,
}: {
  onEdit: (v: Visit) => void;
  onNewFamily: () => void;
}) {
  const { data } = useJunta();
  const [scheduling, setScheduling] = useState<Visit | null>(null);
  if (!data.families.length)
    return (
      <Empty title="Nenhuma família cadastrada">
        Cadastre as famílias que a Junta quer visitar e depois planeje as visitas.
        {data.admin && (
          <>
            <br />
            <Button className="mt-4" variant="outline" onClick={onNewFamily}>
              Ir para Famílias
            </Button>
          </>
        )}
      </Empty>
    );
  const byWeek = (a: Visit, b: Visit) =>
    (a.date ?? a.week_start).localeCompare(b.date ?? b.week_start) ||
    (a.time ?? "").localeCompare(b.time ?? "");
  const groups = [
    {
      status: "pending" as const,
      title: "Pendentes",
      hint: "Semana e diáconos definidos; falta combinar o dia",
    },
    { status: "scheduled" as const, title: "Agendadas", hint: "Dia e horário combinados" },
    { status: "done" as const, title: "Realizadas", hint: "Últimas visitas feitas" },
  ];
  if (!data.visits.length)
    return (
      <Empty title="Nenhuma visita planejada">
        {data.admin
          ? "Use “Planejar visita” para escolher a família, a semana e os diáconos."
          : "Quando uma visita for planejada para você, ela aparece aqui."}
      </Empty>
    );
  return (
    <>
      {groups.map(({ status, title, hint }) => {
        let list = data.visits.filter((v) => v.status === status).sort(byWeek);
        if (status === "done") list = list.reverse().slice(0, 10);
        if (!list.length) return null;
        return (
          <section key={status} className="mb-8">
            <div className="section-heading">
              <h2>
                {title} <span className="visit-count">{list.length}</span>
              </h2>
              <span className="help-text">{hint}</span>
            </div>
            <div className="mem-list">
              {list.map((v) => (
                <VisitRow key={v.id} v={v} onEdit={onEdit} onSchedule={setScheduling} />
              ))}
            </div>
          </section>
        );
      })}
      {scheduling && <ScheduleForm visit={scheduling} onClose={() => setScheduling(null)} />}
    </>
  );
}

function VisitRow({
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
  const people = v.member_ids
    .map((id) => data.members.find((m) => m.id === id))
    .filter((m) => m !== undefined);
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

  return (
    <div className={`visit-row ${v.status} ${mine ? "mine" : ""}`}>
      <span className="visit-family">
        <strong>{family?.name ?? "Família removida"}</strong>
        {family?.address && <small>{family.address}</small>}
      </span>
      <span className="visit-when">
        {v.status !== "pending" && <CalendarCheck size={14} />}
        <span className="first-cap">{visitWhen(v)}</span>
      </span>
      <span className="visit-people">
        {people.map((m, i) => (
          <span key={m.id} className={`visit-person ${me?.id === m.id ? "me" : ""}`}>
            <Avatar name={m.name} variant={i} photo={m.photo_url} />
            {me?.id === m.id ? "Você" : m.name.split(" ")[0]}
            <LevelTag level={m.level} short />
          </span>
        ))}
      </span>
      <span className={`visit-status ${v.status}`}>{visitStatusLabel[v.status]}</span>
      <span className="visit-actions">
        {can && v.status === "pending" && (
          <Button size="sm" onClick={() => onSchedule(v)}>
            <CalendarCheck />
            Agendar
          </Button>
        )}
        {can && v.status === "scheduled" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void status("done", "Visita marcada como realizada.")}
          >
            <CheckCircle2 />
            Realizada
          </Button>
        )}
        {(can || data.admin) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" title="Mais opções">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {can && v.status !== "pending" && (
                <DropdownMenuItem onSelect={() => onSchedule(v)}>
                  <CalendarCheck />
                  {v.status === "done" ? "Mudar dia" : "Reagendar"}
                </DropdownMenuItem>
              )}
              {can && v.status !== "pending" && (
                <DropdownMenuItem
                  onSelect={() => void status("pending", "A visita voltou para pendente.")}
                >
                  <Undo2 />
                  Voltar para pendente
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
        )}
      </span>
    </div>
  );
}

function FamilyList({
  onEdit,
  onPlan,
}: {
  onEdit: (f: Family) => void;
  onPlan: (familyId: string) => void;
}) {
  const { data, act } = useJunta();
  if (!data.families.length)
    return (
      <Empty title="Nenhuma família cadastrada">
        {data.admin
          ? "Use “Nova família” para cadastrar nome, morada e telefone."
          : "O administrador ainda não cadastrou famílias."}
      </Empty>
    );
  return (
    <div className="mem-list">
      <div className="family-row mem-head">
        <span>Família</span>
        <span>Morada</span>
        <span>Telefone</span>
        <span>Última visita</span>
        <span />
      </div>
      {data.families.map((f) => {
        const visits = data.visits.filter((v) => v.family_id === f.id);
        const last = visits
          .filter((v) => v.status === "done" && v.date)
          .map((v) => v.date!)
          .sort()
          .at(-1);
        const open = visits.find((v) => v.status !== "done");
        return (
          <div className="family-row" key={f.id}>
            <span className="visit-family">
              <strong>{f.name}</strong>
              {f.notes && <small>{f.notes}</small>}
            </span>
            <span className="family-cell">
              {f.address ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.address)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin size={14} />
                  {f.address}
                </a>
              ) : (
                "—"
              )}
            </span>
            <span className="family-cell tabular-nums">
              {f.phone ? (
                <a href={`tel:${f.phone.replace(/\s/g, "")}`}>
                  <Phone size={14} />
                  {f.phone}
                </a>
              ) : (
                "—"
              )}
            </span>
            <span className="family-cell">
              {open ? (
                <span className={`visit-status ${open.status}`}>
                  {visitStatusLabel[open.status]}
                </span>
              ) : last ? (
                dateLabel(last, { day: "numeric", month: "short", year: "numeric" }).replaceAll(
                  ".",
                  "",
                )
              ) : (
                "Nunca"
              )}
            </span>
            <span className="visit-actions">
              {data.admin && !open && (
                <Button size="sm" variant="outline" onClick={() => onPlan(f.id)}>
                  Planejar visita
                </Button>
              )}
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" title="Mais opções">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(f)}>
                      <Pencil />
                      Editar família
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(
                          `Excluir a ${f.name}?${visits.length ? ` As ${visits.length} visita(s) dela também serão excluídas.` : ""}`,
                        ).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteFamily({ data: { id: f.id } }),
                              "Família excluída.",
                              (d) => ({
                                ...d,
                                families: d.families.filter((x) => x.id !== f.id),
                                visits: d.visits.filter((x) => x.family_id !== f.id),
                              }),
                            ),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir família
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function FamilyForm({ family, onClose }: { family: Family | null; onClose: () => void }) {
  const { act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      address: String(f.get("address")).trim(),
      phone: String(f.get("phone")),
      notes: String(f.get("notes")).trim(),
    };
    setBusy(true);
    const ok = await act(
      () => saveFamily({ data: { ...values, ...(family ? { id: family.id } : {}) } }),
      "Família salva.",
      (d) => ({
        ...d,
        families: family
          ? d.families.map((x) => (x.id === family.id ? { ...x, ...values } : x))
          : [
              ...d.families,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={family ? "Editar família" : "Nova família"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Família">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={family?.name}
            placeholder="Ex.: Família Carvalho"
          />
        </Field>
        <Field label="Morada">
          <input
            name="address"
            defaultValue={family?.address}
            placeholder="Rua, número, andar, localidade"
          />
        </Field>
        <Field label="Telefone">
          <PhoneInput name="phone" defaultValue={family?.phone} />
        </Field>
        <Field label="Observações (opcional)">
          <textarea name="notes" maxLength={500} rows={3} defaultValue={family?.notes} />
        </Field>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** The next 12 weeks (Monday–Sunday) plus the visit's own week, if it is older. */
function weekOptions(current: string | null) {
  const first = weekStart(localDate());
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(first, i * 7));
  if (current && !weeks.includes(current)) weeks.unshift(current);
  return weeks;
}

function VisitForm({
  visit,
  familyId,
  onClose,
}: {
  visit: Visit | null;
  familyId: string | null;
  onClose: () => void;
}) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  const deacons = data.members.filter((m) => m.active);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      family_id: String(f.get("family")),
      week_start: String(f.get("week")),
      member_ids: f.getAll("member").map(String),
      notes: String(f.get("notes")).trim(),
    };
    if (!values.member_ids.length) {
      alert("Escolha pelo menos um diácono.");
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
                status: "pending",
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
        <Field label="Semana">
          <Select name="week" required defaultValue={visit?.week_start ?? weekOptions(null)[1]}>
            {weekOptions(visit?.week_start ?? null).map((w) => (
              <option key={w} value={w}>
                Semana de {weekLabel(w)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="field">Diáconos responsáveis</div>
        <div className="visit-pick">
          {deacons.map((m, i) => (
            <label className="form-check" key={m.id}>
              <input
                type="checkbox"
                name="member"
                value={m.id}
                defaultChecked={visit?.member_ids.includes(m.id)}
              />
              <Avatar name={m.name} variant={i} photo={m.photo_url} />
              {m.name}
              <LevelTag level={m.level} />
            </label>
          ))}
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
      description={`Semana de ${weekLabel(visit.week_start)}`}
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
