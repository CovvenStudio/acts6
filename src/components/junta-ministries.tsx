import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Eraser,
  Layers,
  Link2,
  MessageCircle,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { useJunta } from "./junta-context";
import { Avatar, Empty, Field, Modal, PhoneInput, Submit } from "./junta-common";
import { MinistryIcon, RosterGrid } from "./junta-roster-grid";
import { AreaPanel, type AreaItem } from "./junta-area-panel";
import { useQueryClient } from "@tanstack/react-query";
import {
  autoRoster,
  dateLabel,
  ministryDates,
  ministryDayLabel,
  servedDate,
  weekDays,
  rosterWeekLabel,
  localDate,
  rosterConflicts,
  rosterSlots,
  slotCount,
  slotLabel,
  weekdayNames,
  type JuntaData,
  type Ministry,
  type Roster,
  type RosterView as RosterViewType,
  type Volunteer,
} from "@/lib/junta-types";
import {
  deleteMinistry,
  deleteRosterView,
  saveRosterView,
  deleteVolunteer,
  saveMinistry,
  saveRosters,
  confirmRosterDay,
  saveVolunteer,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm } from "@/lib/confirm";
import { Busy } from "./loader";

type Tab = "roster" | "ministries" | "people";
type RosterInput = Pick<Roster, "ministry_id" | "date" | "slots">;

function monthTitle(month: string) {
  const label = new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label[0]?.toUpperCase() + label.slice(1);
}
function shiftMonth(month: string, n: number) {
  const d = new Date(`${month}-15T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return localDate(d).slice(0, 7);
}
/** Demo: apply roster changes to local data. */
function withRosters(d: JuntaData, changes: RosterInput[]): JuntaData {
  let rosters = d.rosters;
  for (const c of changes) {
    const found = rosters.find((r) => r.ministry_id === c.ministry_id && r.date === c.date);
    const next = {
      ...found,
      ...c,
      id: found?.id ?? `${c.ministry_id}:${c.date}`,
      updated_at: new Date().toISOString(),
    };
    rosters = found ? rosters.map((r) => (r === found ? next : r)) : [...rosters, next];
  }
  return { ...d, rosters };
}
function namesOf(data: JuntaData, ids: string[]) {
  return ids.map((id) => data.volunteers.find((v) => v.id === id)?.name ?? "?").join("/");
}

/** One ministry at a glance, for the orbit stage: people, vacancies and the month. */
function ministryArea(data: JuntaData, m: Ministry, month: string, onOpen: () => void): AreaItem {
  const today = localDate();
  const dates = ministryDates(data.rosters, m, month);
  const next = dates.find((d) => d >= today);
  const conflicts = rosterConflicts(data, month);
  const people = data.volunteers.filter((v) => v.active && v.ministry_ids.includes(m.id));
  const all = dates.map((date) => ({ date, slots: rosterSlots(data.rosters, m, date) }));
  const vacancies = all.reduce((n, d) => n + d.slots.filter((s) => !s.length).length, 0);
  const dayOf = (row: string) => servedDate(data.rosters, m, row) ?? "";
  const clashes = all.reduce(
    (n, d) =>
      n + d.slots.filter((s) => s.some((id) => conflicts.get(dayOf(d.date))?.has(id))).length,
    0,
  );
  return {
    id: m.id,
    label: m.name,
    short: m.name.length > 14 ? m.name.split(" ")[0] : m.name,
    icon: <MinistryIcon name={m.name} size={15} />,
    badge: clashes || undefined,
    lead:
      m.description ||
      `${ministryDayLabel(m)} · ${slotCount(m)} ${slotCount(m) === 1 ? "lugar" : "lugares"} por dia`,
    points: all.map(({ date, slots }) => {
      const clash = slots.some((s) => s.some((id) => conflicts.get(dayOf(date))?.has(id)));
      const gaps = slots.filter((s) => !s.length).length;
      return {
        title:
          m.weekday === null
            ? `Semana ${rosterWeekLabel(date)} · ${
                servedDate(data.rosters, m, date)
                  ? dateLabel(servedDate(data.rosters, m, date)!, {
                      weekday: "short",
                      day: "numeric",
                    }).replace(".", "")
                  : "a combinar"
              }`
            : `${dateLabel(date, { day: "numeric", month: "short" }).replace(".", "")}${date === next ? " · próximo" : ""}`,
        rows: m.roles.length
          ? slots.map((s, i) => ({
              label: slotLabel(m, i),
              value: s.length ? namesOf(data, s) : "Vaga",
              vacant: !s.length,
              alert: s.some((id) => conflicts.get(dayOf(date))?.has(id)),
            }))
          : undefined,
        sub: m.roles.length
          ? undefined
          : (slots
              .filter((s) => s.length)
              .map((s) => namesOf(data, s))
              .join(", ") || "Sem escala") +
            (!m.roles.length && gaps && gaps < slots.length
              ? ` · ${gaps} ${gaps === 1 ? "vaga" : "vagas"}`
              : ""),
        tone: clash
          ? ("danger" as const)
          : gaps
            ? ("warn" as const)
            : date === next
              ? ("info" as const)
              : undefined,
      };
    }),
    empty: "Nenhum dia neste mês.",
    facts: [
      { label: "Pessoas", value: people.length },
      { label: "Vagas no mês", value: vacancies },
      { label: "Conflitos", value: clashes },
    ],
    actions: [{ label: "Abrir escala", primary: true, onClick: onOpen }],
  };
}

export function Ministries() {
  const { data } = useJunta();
  const [tab, setTab] = useState<Tab>("roster");
  const [focus, setFocus] = useState<string | null>(null);
  const [ministry, setMinistry] = useState<Ministry | "new" | null>(null);
  const [person, setPerson] = useState<Volunteer | "new" | null>(null);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Ministérios</h1>
          <p className="heading-subtitle">
            Quem serve em cada ministério e a escala de cada domingo
          </p>
        </div>
        {data.admin && tab !== "roster" && (
          <Button onClick={() => (tab === "ministries" ? setMinistry("new") : setPerson("new"))}>
            <Plus />
            {tab === "ministries" ? "Novo ministério" : "Nova pessoa"}
          </Button>
        )}
      </div>

      <div className="filter-bar">
        <div className="segmented">
          {(
            [
              ["roster", "Escala"],
              ["ministries", `Ministérios (${data.ministries.length})`],
              ["people", `Pessoas (${data.volunteers.filter((v) => v.active).length})`],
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

      {tab === "roster" ? (
        <RosterView onMinistries={() => setTab("ministries")} initial={focus} />
      ) : tab === "ministries" ? (
        <MinistryList
          onEdit={setMinistry}
          onOpen={(id) => {
            setFocus(id);
            setTab("roster");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ) : (
        <PeopleList onEdit={setPerson} />
      )}

      {ministry && (
        <MinistryForm
          ministry={ministry === "new" ? null : ministry}
          onClose={() => setMinistry(null)}
        />
      )}
      {person && (
        <PersonForm person={person === "new" ? null : person} onClose={() => setPerson(null)} />
      )}
    </>
  );
}

// ---- Escala: one ministry, or a saved view of several, one row per day ----
type Selection = { kind: "ministry"; id: string } | { kind: "view"; id: string };

function RosterView({
  onMinistries,
  initial,
}: {
  onMinistries: () => void;
  initial: string | null;
}) {
  const { data, act } = useJunta();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [selected, setSelected] = useState<Selection | null>(
    initial ? { kind: "ministry", id: initial } : null,
  );
  const [viewForm, setViewForm] = useState<RosterViewType | "new" | null>(null);
  const [editing, setEditing] = useState<{ ministry: Ministry; date: string; slot: number } | null>(
    null,
  );
  const [confirming, setConfirming] = useState<{ ministry: Ministry; week: string } | null>(null);
  const today = localDate();
  const views = data.roster_views.filter((v) => v.kind === "custom");
  const view = selected?.kind === "view" ? (views.find((v) => v.id === selected.id) ?? null) : null;
  const ministries = view
    ? view.ministry_ids
        .map((id) => data.ministries.find((m) => m.id === id))
        .filter((m) => m !== undefined)
    : [
        data.ministries.find((m) => selected?.kind === "ministry" && m.id === selected.id) ??
          data.ministries[0],
      ].filter((m) => m !== undefined);
  const conflicts = rosterConflicts(data, month);
  const names = new Map(data.volunteers.map((v) => [v.id, v.name]));
  // How many conflicting slots a set of ministries has this month.
  const clashes = (list: Ministry[]) =>
    list.reduce(
      (sum, m) =>
        sum +
        ministryDates(data.rosters, m, month).reduce(
          (n, date) =>
            n +
            rosterSlots(data.rosters, m, date).filter((s) =>
              s.some((id) => conflicts.get(servedDate(data.rosters, m, date) ?? "")?.has(id)),
            ).length,
          0,
        ),
      0,
    );

  if (!ministries.length)
    return (
      <Empty title="Nenhum ministério cadastrado">
        Cadastre os ministérios e as pessoas de cada um; a escala do mês aparece aqui.
        {data.admin && (
          <>
            <br />
            <Button className="mt-4" variant="outline" onClick={onMinistries}>
              Ir para Ministérios
            </Button>
          </>
        )}
      </Empty>
    );

  const title = view?.name ?? ministries[0]!.name;
  const vacancies = ministries.reduce(
    (sum, m) =>
      sum +
      ministryDates(data.rosters, m, month).reduce(
        (n, date) => n + rosterSlots(data.rosters, m, date).filter((s) => !s.length).length,
        0,
      ),
    0,
  );
  const shownIds = new Set(ministries.map((m) => m.id));
  const monthClashes = clashes(ministries);
  const isActive = (s: Selection) =>
    s.kind === "view" ? view?.id === s.id : !view && ministries[0]?.id === s.id;

  const fill = () => {
    const changes = autoRoster(data, month).filter((c) => shownIds.has(c.ministry_id));
    return act(
      () => saveRosters({ data: { rosters: changes } }),
      "Vagas preenchidas.",
      (d) => withRosters(d, changes),
    );
  };
  const clear = () => {
    const changes = ministries.flatMap((m) =>
      ministryDates(data.rosters, m, month).map((date) => ({
        ministry_id: m.id,
        date,
        slots: Array.from({ length: slotCount(m) }, () => []),
      })),
    );
    return act(
      () => saveRosters({ data: { rosters: changes } }),
      "Escala do mês limpa.",
      (d) => withRosters(d, changes),
    );
  };
  const shareWhatsApp = () => {
    const lines = [`*${title} · ${monthTitle(month)}*`];
    const dates = [
      ...new Set(ministries.flatMap((m) => ministryDates(data.rosters, m, month))),
    ].sort();
    const longDay = (d: string) => dateLabel(d, { weekday: "long", day: "numeric", month: "long" });
    for (const date of dates) {
      const here = ministries.filter((m) => ministryDates(data.rosters, m, month).includes(date));
      const weekly = here.every((m) => m.weekday === null);
      lines.push("", `*${weekly ? `Semana ${rosterWeekLabel(date)}` : longDay(date)}*`);
      for (const m of here) {
        if (m.weekday === null) {
          const served = servedDate(data.rosters, m, date);
          lines.push(`${m.name} · ${served ? longDay(served) : "dia a combinar"}`);
        }
        const slots = rosterSlots(data.rosters, m, date);
        if (m.roles.length)
          slots.forEach((s, i) =>
            lines.push(
              `${ministries.length > 1 ? `${m.name} · ` : ""}${slotLabel(m, i)}: ${s.length ? namesOf(data, s) : "—"}`,
            ),
          );
        else {
          const filled = slots.filter((s) => s.length).map((s) => namesOf(data, s));
          lines.push(`${m.name}: ${filled.length ? filled.join(", ") : "—"}`);
        }
      }
    }
    const text = lines.join("\n");
    void navigator.clipboard.writeText(text).then(
      () => toast.success("Escala copiada.", { description: "Cole no grupo do WhatsApp." }),
      () => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener"),
    );
  };
  /** Copies the public link of this view, or of the ministry (created the first time). */
  const copyLink = async () => {
    if (data.demo) {
      toast.info("Na demonstração não há links públicos.", {
        description: "Entre na sua conta para compartilhar a escala.",
      });
      return;
    }
    let id = view?.id;
    if (!id) {
      const m = ministries[0]!;
      id = data.roster_views.find(
        (v) => v.kind === "ministry" && v.ministry_ids.length === 1 && v.ministry_ids[0] === m.id,
      )?.id;
      if (!id) {
        try {
          id = await saveRosterView({
            data: { name: m.name, ministry_ids: [m.id], kind: "ministry" },
          });
          void queryClient.invalidateQueries({ queryKey: ["junta"] });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Não foi possível criar o link.");
          return;
        }
      }
    }
    const url = `${window.location.origin}/escala/${id}`;
    await navigator.clipboard.writeText(url).then(
      () =>
        toast.success("Link público copiado.", {
          description: "Quem tiver o link vê a escala, sem precisar entrar.",
        }),
      () => toast.info(url),
    );
  };

  const openRoster = (id: string) => {
    setSelected({ kind: "ministry", id });
    document.querySelector(".min-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      {data.ministries.length > 1 && (
        <AreaPanel
          label="Ministérios"
          initial={ministries[0]?.id}
          items={data.ministries.map((m, i) =>
            ministryArea(data, m, month, () => openRoster(m.id)),
          )}
        />
      )}
      <nav className="min-tabs" aria-label="Ministérios e visões">
        {data.ministries.map((m, i) => {
          const n = clashes([m]);
          return (
            <button
              key={m.id}
              type="button"
              className={`min-tab tone-${i % 6} ${isActive({ kind: "ministry", id: m.id }) ? "active" : ""}`}
              onClick={() => setSelected({ kind: "ministry", id: m.id })}
            >
              <MinistryIcon name={m.name} />
              {m.name}
              {n > 0 && <span className="min-tab-alert">{n}</span>}
            </button>
          );
        })}
        {views.length > 0 && <span className="min-tabs-sep" aria-hidden="true" />}
        {views.map((v) => {
          const n = clashes(
            v.ministry_ids
              .map((id) => data.ministries.find((m) => m.id === id))
              .filter((m) => m !== undefined),
          );
          return (
            <button
              key={v.id}
              type="button"
              className={`min-tab view ${isActive({ kind: "view", id: v.id }) ? "active" : ""}`}
              onClick={() => setSelected({ kind: "view", id: v.id })}
            >
              <Layers size={14} />
              {v.name}
              {n > 0 && <span className="min-tab-alert">{n}</span>}
            </button>
          );
        })}
        {data.admin && data.ministries.length > 1 && (
          <button
            type="button"
            className="min-tab add"
            onClick={() => setViewForm("new")}
            title="Juntar ministérios numa visão"
          >
            <Plus size={14} />
            Nova visão
          </button>
        )}
      </nav>

      <div className="aid-month">
        <div className="aid-month-nav">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mês anterior"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <strong>{monthTitle(month)}</strong>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="roster-actions">
          <span className="help-text">
            {vacancies
              ? `${vacancies} ${vacancies === 1 ? "vaga" : "vagas"} em aberto`
              : "Tudo preenchido"}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Share2 />
                Compartilhar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {data.admin && (
                <DropdownMenuItem onSelect={() => void copyLink()}>
                  <Link2 />
                  Copiar link público
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={shareWhatsApp}>
                <MessageCircle />
                Copiar texto para WhatsApp
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {data.admin && (
            <>
              <Button size="sm" onClick={() => void fill()} disabled={!vacancies}>
                <Sparkles />
                Preencher vagas
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost" title="Mais opções">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {view && (
                    <DropdownMenuItem onSelect={() => setViewForm(view)}>
                      <Pencil />
                      Editar visão
                    </DropdownMenuItem>
                  )}
                  {view && (
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(
                          `Excluir a visão “${view.name}”? O link público dela deixa de funcionar.`,
                        ).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteRosterView({ data: { id: view.id } }),
                              "Visão excluída.",
                              (d) => ({
                                ...d,
                                roster_views: d.roster_views.filter((x) => x.id !== view.id),
                              }),
                            ).then((ok) => ok && setSelected(null)),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir visão
                    </DropdownMenuItem>
                  )}
                  {view && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() =>
                      void askConfirm(
                        `Limpar a escala de ${title} em ${monthTitle(month).toLowerCase()}?`,
                      ).then((ok) => ok && void clear())
                    }
                  >
                    <Eraser />
                    Limpar o mês
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      {monthClashes > 0 && (
        <div className="roster-alert" role="alert">
          <TriangleAlert size={16} />
          <div>
            <strong>
              {monthClashes === 1
                ? "1 pessoa escalada em dois lugares no mesmo dia"
                : `${monthClashes} escalas com a mesma pessoa em dois lugares no mesmo dia`}
            </strong>
            <ul>
              {[...conflicts]
                .flatMap(([date, people]) =>
                  [...people]
                    .filter(([, places]) =>
                      ministries.some((m) =>
                        places.some((p) => p === m.name || p.startsWith(`${m.name} · `)),
                      ),
                    )
                    .map(([id, places]) => ({ date, id, places })),
                )
                .sort((a, b) => a.date.localeCompare(b.date))
                .map(({ date, id, places }) => (
                  <li key={`${date}-${id}`}>
                    {names.get(id)} ·{" "}
                    {dateLabel(date, { day: "numeric", month: "short" }).replace(".", "")}:{" "}
                    {places.join(" e ")}
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}

      <RosterGrid
        ministries={ministries}
        allMinistries={data.ministries}
        rosters={data.rosters}
        names={names}
        month={month}
        today={today}
        conflicts={conflicts}
        onEdit={
          data.admin ? (ministry, date, slot) => setEditing({ ministry, date, slot }) : undefined
        }
        onConfirmDay={
          data.admin ? (ministry, week) => setConfirming({ ministry, week }) : undefined
        }
      />

      {editing && <SlotForm {...editing} onClose={() => setEditing(null)} />}
      {confirming && <ConfirmDayForm {...confirming} onClose={() => setConfirming(null)} />}
      {viewForm && (
        <ViewForm
          view={viewForm === "new" ? null : viewForm}
          onClose={() => setViewForm(null)}
          onSaved={(id) => setSelected({ kind: "view", id })}
        />
      )}
    </>
  );
}

/** Pick the ministries shown together, and name the view. */
function ViewForm({
  view,
  onClose,
  onSaved,
}: {
  view: RosterViewType | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      ministry_ids: f.getAll("ministry").map(String),
      kind: "custom" as const,
    };
    if (!values.ministry_ids.length) {
      alert("Escolha pelo menos um ministério.");
      return;
    }
    let id = view?.id ?? `demo-view-${crypto.randomUUID()}`;
    setBusy(true);
    const ok = await act(
      async () => {
        id = await saveRosterView({ data: { ...values, ...(view ? { id: view.id } : {}) } });
      },
      view ? "Visão atualizada." : "Visão criada.",
      (d) => ({
        ...d,
        roster_views: view
          ? d.roster_views.map((x) => (x.id === view.id ? { ...x, ...values } : x))
          : [...d.roster_views, { ...values, id, created_at: new Date().toISOString() }],
      }),
    );
    setBusy(false);
    if (ok) {
      onSaved(id);
      onClose();
    }
  }
  return (
    <Modal
      title={view ? "Editar visão" : "Nova visão"}
      description="Junte ministérios para ver (e compartilhar) as escalas lado a lado."
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Nome da visão">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={view?.name}
            placeholder="Ex.: Domingo: acolhimento"
          />
        </Field>
        <div className="field">Ministérios</div>
        {data.ministries.map((m) => (
          <label className="form-check" key={m.id}>
            <input
              type="checkbox"
              name="ministry"
              value={m.id}
              defaultChecked={view?.ministry_ids.includes(m.id) ?? false}
            />
            <MinistryIcon name={m.name} />
            {m.name}
          </label>
        ))}
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** Who fills one slot; up to four people, for pairs like "Denise/Ana Raquel". */
function SlotForm({
  ministry,
  date,
  slot,
  onClose,
}: {
  ministry: Ministry;
  date: string;
  slot: number;
  onClose: () => void;
}) {
  const { data, act } = useJunta();
  const slots = rosterSlots(data.rosters, ministry, date);
  const [chosen, setChosen] = useState<string[]>(slots[slot] ?? []);
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  // Where everyone already serves that day.
  const servingAt = new Map<string, string>();
  // The real day of this row ("qualquer dia" weeks: the confirmed day, if any).
  const day = servedDate(data.rosters, ministry, date);
  for (const m of data.ministries) {
    // The row of each ministry that falls on that day.
    const row =
      m.weekday === null
        ? data.rosters.find(
            (r) => r.ministry_id === m.id && r.confirmed_date && r.confirmed_date === day,
          )?.date
        : day && ministryDates(data.rosters, m, day.slice(0, 7)).includes(day)
          ? day
          : undefined;
    if (!row) continue;
    rosterSlots(data.rosters, m, row).forEach((s, i) =>
      s.forEach((id) => {
        if (!(m.id === ministry.id && i === slot))
          servingAt.set(id, m.roles.length ? `${m.name} · ${slotLabel(m, i)}` : m.name);
      }),
    );
  }
  const active = data.volunteers.filter((v) => v.active);
  const own = active.filter((v) => v.ministry_ids.includes(ministry.id));
  const others = active.filter((v) => !v.ministry_ids.includes(ministry.id));
  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-4)));

  async function save(ids: string[]) {
    const next = slots.map((s, i) => (i === slot ? ids : s));
    const change = { ministry_id: ministry.id, date, slots: next };
    setBusy(true);
    const ok = await act(
      () => saveRosters({ data: { rosters: [change] } }),
      "Escala atualizada.",
      (d) => withRosters(d, [change]),
    );
    setBusy(false);
    if (ok) onClose();
  }
  const row = (v: Volunteer) => (
    <label className="form-check slot-person" key={v.id}>
      <input type="checkbox" checked={chosen.includes(v.id)} onChange={() => toggle(v.id)} />
      {v.name}
      {servingAt.has(v.id) && <small>já em {servingAt.get(v.id)}</small>}
    </label>
  );
  return (
    <Modal
      title={`${ministry.name} · ${slotLabel(ministry, slot)}`}
      description={`${
        ministry.weekday === null
          ? `Semana ${rosterWeekLabel(date)} · ${day ? dateLabel(day, { weekday: "long", day: "numeric" }) : "dia a combinar"}`
          : dateLabel(date, { weekday: "long", day: "numeric", month: "long" })
      }. Marque duas pessoas para uma dupla. Em laranja, quem já serve noutro lugar nesse dia.`}
      open
      onClose={onClose}
    >
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void save(chosen);
        }}
      >
        <div className="visit-pick">
          {own.length ? own.map(row) : <p className="help-text py-2">Ninguém neste ministério.</p>}
          {all && others.length > 0 && (
            <>
              <div className="slot-sep">Outras pessoas</div>
              {others.map(row)}
            </>
          )}
        </div>
        {!all && others.length > 0 && (
          <Button
            type="button"
            variant="link"
            className="px-0 -mt-2 mb-2"
            onClick={() => setAll(true)}
          >
            Mostrar pessoas de outros ministérios
          </Button>
        )}
        <div className="dialog-submit">
          {(slots[slot] ?? []).length > 0 && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto text-destructive"
              disabled={busy}
              onClick={() => void save([])}
            >
              Deixar vaga
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? <Busy>Salvando…</Busy> : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** "Qualquer dia" ministries: pick the day the team agreed on, within the week. */
function ConfirmDayForm({
  ministry,
  week,
  onClose,
}: {
  ministry: Ministry;
  week: string;
  onClose: () => void;
}) {
  const { data, act } = useJunta();
  const current = servedDate(data.rosters, ministry, week);
  const [picked, setPicked] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);
  async function save(confirmed: string | null) {
    setBusy(true);
    const ok = await act(
      () =>
        confirmRosterDay({
          data: { ministry_id: ministry.id, week, confirmed_date: confirmed },
        }),
      confirmed
        ? `Dia confirmado: ${dateLabel(confirmed, { weekday: "long", day: "numeric", month: "long" })}.`
        : "O dia voltou a ficar a combinar.",
      (d) => {
        const found = d.rosters.find((r) => r.ministry_id === ministry.id && r.date === week);
        const next = {
          id: found?.id ?? `${ministry.id}:${week}`,
          ministry_id: ministry.id,
          date: week,
          slots: found?.slots ?? Array.from({ length: slotCount(ministry) }, () => []),
          confirmed_date: confirmed,
          updated_at: new Date().toISOString(),
        };
        return {
          ...d,
          rosters: found ? d.rosters.map((r) => (r === found ? next : r)) : [...d.rosters, next],
        };
      },
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal
      title={`${ministry.name} · semana de ${rosterWeekLabel(week)}`}
      description="Escolha o dia que a equipe combinou. Ele aparece na escala e no link público."
      open
      onClose={onClose}
    >
      <div className="day-pick" role="radiogroup" aria-label="Dia combinado">
        {weekDays(week).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={picked === d}
            className={picked === d ? "on" : ""}
            onClick={() => setPicked(d)}
          >
            <small>{dateLabel(d, { weekday: "short" }).replace(".", "")}</small>
            <strong>{Number(d.slice(8))}</strong>
          </button>
        ))}
      </div>
      <div className="dialog-submit">
        {current && (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={busy}
            onClick={() => void save(null)}
          >
            Voltar para “a combinar”
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={busy || !picked || picked === current}
          onClick={() => void save(picked)}
        >
          {busy ? <Busy>Salvando…</Busy> : "Confirmar dia"}
        </Button>
      </div>
    </Modal>
  );
}

// ---- Ministérios ----
function MinistryList({
  onEdit,
  onOpen,
}: {
  onEdit: (m: Ministry) => void;
  onOpen: (id: string) => void;
}) {
  const { data, act } = useJunta();
  const today = localDate();
  const month = today.slice(0, 7);
  if (!data.ministries.length)
    return (
      <Empty title="Nenhum ministério cadastrado">
        {data.admin
          ? "Use “Novo ministério”: nome, dia da semana e quantas pessoas servem por dia."
          : "O administrador ainda não cadastrou ministérios."}
      </Empty>
    );
  return (
    <div className="mcard-grid">
      {data.ministries.map((m, index) => {
        const people = data.volunteers.filter((v) => v.ministry_ids.includes(m.id) && v.active);
        const weekly = m.weekday === null;
        // Rows of this month and the next, to find the next one coming up.
        const rows = [month, shiftMonth(month, 1)].flatMap((mo) =>
          ministryDates(data.rosters, m, mo),
        );
        const next = rows.find((d) => (weekly ? weekDays(d).at(-1)! >= today : d >= today));
        const nextSlots = next ? rosterSlots(data.rosters, m, next) : [];
        const nextNames = nextSlots
          .flat()
          .map((id) => data.volunteers.find((v) => v.id === id)?.name.split(" ")[0])
          .filter(Boolean);
        const nextOpen = nextSlots.filter((x) => !x.length).length;
        const served = next ? servedDate(data.rosters, m, next) : null;
        const monthOpen = ministryDates(data.rosters, m, month)
          .filter((d) => (weekly ? weekDays(d).at(-1)! >= today : d >= today))
          .reduce((n, d) => n + rosterSlots(data.rosters, m, d).filter((x) => !x.length).length, 0);
        const perDay = slotCount(m);
        const shown = people.slice(0, 6);
        return (
          <article className={`mcard mtone-${index % 6}`} key={m.id}>
            <header className="mcard-head">
              <span className="mcard-icon">
                <MinistryIcon name={m.name} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h3>{m.name}</h3>
                <p className="mcard-meta">
                  {weekly
                    ? "Dia a combinar"
                    : `Todo ${weekdayNames[m.weekday!]?.toLowerCase().replace("-feira", "")}`}
                  {" · "}
                  {m.roles.length
                    ? `${m.roles.length} funções`
                    : `${perDay} ${perDay === 1 ? "pessoa" : "pessoas"} por ${weekly ? "semana" : "dia"}`}
                </p>
              </div>
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" title="Mais opções" className="-mr-2 -mt-1">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(m)}>
                      <Pencil />
                      Editar ministério
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(`Excluir ${m.name} e as escalas dele?`).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteMinistry({ data: { id: m.id } }),
                              "Ministério excluído.",
                              (d) => ({
                                ...d,
                                ministries: d.ministries.filter((x) => x.id !== m.id),
                                rosters: d.rosters.filter((r) => r.ministry_id !== m.id),
                                volunteers: d.volunteers.map((v) => ({
                                  ...v,
                                  ministry_ids: v.ministry_ids.filter((id) => id !== m.id),
                                })),
                              }),
                            ),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir ministério
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </header>

            {m.description && <p className="mcard-desc">{m.description}</p>}
            {m.roles.length > 0 && (
              <div className="mcard-roles">
                {m.roles.map((r) => (
                  <span key={r}>{r}</span>
                ))}
              </div>
            )}

            <div className="mcard-next">
              <span className="mcard-label">
                {next
                  ? weekly
                    ? `Semana ${rosterWeekLabel(next)}${served ? ` · ${dateLabel(served, { weekday: "short", day: "numeric" }).replace(".", "")}` : " · dia a combinar"}`
                    : `Próximo · ${dateLabel(next, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")}`
                  : "Próximo"}
              </span>
              {next ? (
                <strong className={nextNames.length ? "" : "empty"}>
                  {nextNames.length ? nextNames.join(", ") : "Ninguém escalado ainda"}
                  {nextNames.length > 0 && nextOpen > 0 && (
                    <em>
                      {" "}
                      + {nextOpen} {nextOpen === 1 ? "vaga" : "vagas"}
                    </em>
                  )}
                </strong>
              ) : (
                <strong className="empty">Sem datas</strong>
              )}
            </div>

            <footer className="mcard-foot">
              <div className="mcard-team" title={people.map((v) => v.name).join(", ")}>
                {shown.length ? (
                  <span className="mcard-stack">
                    {shown.map((v, i) => (
                      <Avatar key={v.id} name={v.name} variant={i} />
                    ))}
                    {people.length > shown.length && (
                      <span className="mcard-more">+{people.length - shown.length}</span>
                    )}
                  </span>
                ) : null}
                <span className="mcard-count">
                  {people.length
                    ? `${people.length} ${people.length === 1 ? "pessoa" : "pessoas"}`
                    : "Ninguém ainda"}
                  {monthOpen > 0 && (
                    <span className="mcard-open">
                      {monthOpen} {monthOpen === 1 ? "vaga" : "vagas"} no mês
                    </span>
                  )}
                </span>
              </div>
              <Button size="sm" variant="outline" onClick={() => onOpen(m.id)}>
                Ver escala
                <ArrowRight />
              </Button>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

function MinistryForm({ ministry, onClose }: { ministry: Ministry | null; onClose: () => void }) {
  const { act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      description: String(f.get("description")).trim(),
      slots: Number(f.get("slots")) || 1,
      roles: String(f.get("roles") ?? "")
        .split("\n")
        .map((r) => r.trim())
        .filter(Boolean),
      weekday: f.get("weekday") === "" ? null : Number(f.get("weekday")),
    };
    setBusy(true);
    const ok = await act(
      () => saveMinistry({ data: { ...values, ...(ministry ? { id: ministry.id } : {}) } }),
      "Ministério salvo.",
      (d) => ({
        ...d,
        ministries: ministry
          ? d.ministries.map((x) => (x.id === ministry.id ? { ...x, ...values } : x))
          : [
              ...d.ministries,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={ministry ? "Editar ministério" : "Novo ministério"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nome">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={ministry?.name}
            placeholder="Ex.: Recepção"
          />
        </Field>
        <Field label="Descrição (opcional)">
          <input name="description" defaultValue={ministry?.description} />
        </Field>
        <Field label="Funções de cada domingo (opcional)">
          <textarea
            name="roles"
            rows={4}
            defaultValue={ministry?.roles.join("\n")}
            placeholder={"Uma por linha, ex.:\nHolyrics\nTransmissão/Gravação"}
          />
          <span className="help-text font-normal">
            Com funções, cada uma vira uma coluna da escala com uma pessoa. Sem funções, vale o
            número de pessoas por dia.
          </span>
        </Field>
        <div className="form-grid">
          <Field label="Pessoas por dia">
            <input
              name="slots"
              type="number"
              min="1"
              max="20"
              required
              defaultValue={ministry?.slots ?? 2}
            />
          </Field>
          <Field label="Dia da semana">
            <Select name="weekday" defaultValue={ministry ? (ministry.weekday ?? "") : 0}>
              {weekdayNames.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
              <option value="">Qualquer dia (a combinar)</option>
            </Select>
          </Field>
        </div>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

// ---- Pessoas ----
function PeopleList({ onEdit }: { onEdit: (v: Volunteer) => void }) {
  const { data, act } = useJunta();
  const [search, setSearch] = useState("");
  // Ministry filter: none picked = everyone; "any" = in at least one picked, "all" = in every one.
  const [picked, setPicked] = useState<string[]>([]);
  const [match, setMatch] = useState<"any" | "all">("any");
  const [multi, setMulti] = useState(false);
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const month = localDate().slice(0, 7);
  const monthName = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const served = new Map<string, number>();
  for (const r of data.rosters)
    if (r.date.startsWith(month))
      for (const id of r.slots.flat()) served.set(id, (served.get(id) ?? 0) + 1);
  const inMinistries = (v: Volunteer) =>
    v.ministry_ids.filter((id) => data.ministries.some((m) => m.id === id));
  const byStatus = (v: Volunteer) =>
    status === "all" || (status === "active" ? v.active : !v.active);
  const people = data.volunteers
    .filter((v) => v.name.toLowerCase().includes(search.toLowerCase()))
    .filter(byStatus)
    .filter((v) => !multi || inMinistries(v).length > 1)
    .filter(
      (v) =>
        !picked.length ||
        (match === "all"
          ? picked.every((id) => v.ministry_ids.includes(id))
          : picked.some((id) => v.ministry_ids.includes(id))),
    )
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  if (!data.volunteers.length)
    return (
      <Empty title="Ninguém cadastrado">
        {data.admin
          ? "Use “Nova pessoa” e marque os ministérios em que ela quer servir."
          : "O administrador ainda não cadastrou ninguém."}
      </Empty>
    );
  return (
    <>
      <div className="people-filters">
        <div className="people-filter-top">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-3.5 text-muted-foreground" size={17} />
            <input
              className="search-input pl-10"
              aria-label="Buscar pessoa"
              placeholder="Buscar pessoa"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="segmented">
            {(
              [
                ["active", "Ativos"],
                ["inactive", "Inativos"],
                ["all", "Todos"],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                variant="ghost"
                size="sm"
                className={status === id ? "selected" : ""}
                onClick={() => setStatus(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="people-chips" role="group" aria-label="Filtrar por ministério">
          <button
            type="button"
            className={`people-chip ${!picked.length && !multi ? "on" : ""}`}
            onClick={() => {
              setPicked([]);
              setMulti(false);
            }}
          >
            Todos os ministérios
          </button>
          {data.ministries.map((m) => {
            const n = data.volunteers.filter(
              (v) => byStatus(v) && v.ministry_ids.includes(m.id),
            ).length;
            const on = picked.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                className={`people-chip ${on ? "on" : ""}`}
                onClick={() => toggle(m.id)}
              >
                {on && <Check size={13} />}
                {m.name}
                <span className="people-chip-n">{n}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={multi}
            className={`people-chip alt ${multi ? "on" : ""}`}
            onClick={() => setMulti((v) => !v)}
          >
            <Layers size={13} />
            Em mais de um ministério
          </button>
        </div>
        {picked.length > 1 && (
          <div className="people-match">
            <span>Mostrar quem está em</span>
            <div className="segmented">
              <Button
                variant="ghost"
                size="sm"
                className={match === "any" ? "selected" : ""}
                onClick={() => setMatch("any")}
              >
                Qualquer um deles
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={match === "all" ? "selected" : ""}
                onClick={() => setMatch("all")}
              >
                Todos ao mesmo tempo
              </Button>
            </div>
          </div>
        )}
        <p className="help-text">
          {people.length} {people.length === 1 ? "pessoa" : "pessoas"}
        </p>
      </div>
      <div className="mem-list">
        <div className="people-row mem-head">
          <span>Nome</span>
          <span>Ministérios</span>
          <span>Telefone</span>
          <span>Escalas em {monthName}</span>
          <span />
        </div>
        {!people.length && <p className="people-none">Ninguém encontrado com esses filtros.</p>}
        {people.map((v) => (
          <div className={`people-row ${v.active ? "" : "inactive"}`} key={v.id}>
            <strong>
              {v.name}
              {!v.active && <span className="mem-inactive">Inativo</span>}
            </strong>
            <span className="min-tags">
              {v.ministry_ids
                .map((id) => data.ministries.find((m) => m.id === id))
                .filter((m) => m !== undefined)
                .map((m) => (
                  <span key={m.id} className={`min-tag ${picked.includes(m.id) ? "on" : ""}`}>
                    {m.name}
                  </span>
                ))}
            </span>
            <span className="tabular-nums text-muted-foreground">{v.phone || "—"}</span>
            <span className="tabular-nums">{served.get(v.id) ?? 0}</span>
            <span className="visit-actions">
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" title="Mais opções">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(v)}>
                      <Pencil />
                      Editar
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(`Excluir ${v.name}? Ela sai também das escalas.`).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteVolunteer({ data: { id: v.id } }),
                              "Pessoa excluída.",
                              (d) => ({
                                ...d,
                                volunteers: d.volunteers.filter((x) => x.id !== v.id),
                                rosters: d.rosters.map((r) => ({
                                  ...r,
                                  slots: r.slots.map((s) => s.filter((id) => id !== v.id)),
                                })),
                              }),
                            ),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function PersonForm({ person, onClose }: { person: Volunteer | null; onClose: () => void }) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      phone: String(f.get("phone")),
      ministry_ids: f.getAll("ministry").map(String),
      active: f.get("active") === "on",
      notes: String(f.get("notes") ?? "").trim(),
    };
    setBusy(true);
    const ok = await act(
      () => saveVolunteer({ data: { ...values, ...(person ? { id: person.id } : {}) } }),
      "Pessoa salva.",
      (d) => ({
        ...d,
        volunteers: person
          ? d.volunteers.map((x) => (x.id === person.id ? { ...x, ...values } : x))
          : [
              ...d.volunteers,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={person ? "Editar pessoa" : "Nova pessoa"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nome">
          <input name="name" required minLength={2} defaultValue={person?.name} />
        </Field>
        <Field label="Telefone / WhatsApp (opcional)">
          <PhoneInput name="phone" defaultValue={person?.phone} />
        </Field>
        <div className="field">Ministérios em que serve</div>
        {data.ministries.map((m) => (
          <label className="form-check" key={m.id}>
            <input
              type="checkbox"
              name="ministry"
              value={m.id}
              defaultChecked={person?.ministry_ids.includes(m.id) ?? false}
            />
            {m.name}
          </label>
        ))}
        <Field label="Observações (opcional)">
          <input name="notes" defaultValue={person?.notes} />
        </Field>
        <label className="form-check">
          <input type="checkbox" name="active" defaultChecked={person?.active ?? true} />
          Disponível para servir
        </label>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}
