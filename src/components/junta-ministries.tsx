import { useState, type FormEvent } from "react";
import {
  Baby,
  Car,
  Coffee,
  DoorOpen,
  MonitorSpeaker,
  Music,
  ChevronLeft,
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
import {
  autoRoster,
  dateLabel,
  datesOn,
  localDate,
  rosterConflicts,
  rosterSlots,
  slotCount,
  slotLabel,
  weekdayNames,
  type JuntaData,
  type Ministry,
  type Roster,
  type Volunteer,
} from "@/lib/junta-types";
import {
  deleteMinistry,
  deleteVolunteer,
  saveMinistry,
  saveRosters,
  saveVolunteer,
} from "@/lib/junta.functions";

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

/** An icon that fits the ministry's name. */
function ministryIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes("estacion")) return Car;
  if (n.includes("recep") || n.includes("acolh")) return DoorOpen;
  if (n.includes("almoço") || n.includes("café") || n.includes("lanche")) return Coffee;
  if (n.includes("louvor") || n.includes("música")) return Music;
  if (n.includes("infantil") || n.includes("crian")) return Baby;
  if (n.includes("som") || n.includes("mídia") || n.includes("projeç")) return MonitorSpeaker;
  return Users;
}

/** One slot of the roster: the person (or pair) with initials, or a dashed vacancy. */
function SlotChip({
  ids,
  conflicts,
  onEdit,
}: {
  ids: string[];
  /** Person → the other places they serve that day. */
  conflicts?: Map<string, string[]> | undefined;
  onEdit?: (() => void) | undefined;
}) {
  const { data } = useJunta();
  const people = ids
    .map((id) => ({ id, v: data.volunteers.find((x) => x.id === id) }))
    .filter((p) => p.v);
  const clash = people.filter(({ id }) => conflicts?.has(id));
  const warning = clash.length
    ? clash
        .map(({ id, v }) => `${v!.name} também está em: ${conflicts!.get(id)!.join(", ")}`)
        .join("\n")
    : undefined;
  const content = people.length ? (
    <>
      <span className="slot-avatars">
        {people.map(({ id, v }) => (
          <Avatar key={id} name={v!.name} variant={data.volunteers.findIndex((x) => x.id === id)} />
        ))}
      </span>
      <span className="slot-name">{people.map(({ v }) => v!.name).join(" & ")}</span>
      {warning && <TriangleAlert size={14} className="slot-warn" aria-label="Conflito" />}
    </>
  ) : (
    <>
      {onEdit && <Plus size={13} />}
      <span className="slot-name">Vaga</span>
    </>
  );
  const className = `slot-chip ${people.length ? "" : "vacant"} ${warning ? "conflict" : ""}`;
  return onEdit ? (
    <button type="button" className={className} onClick={onEdit} title={warning ?? "Editar vaga"}>
      {content}
    </button>
  ) : (
    <span className={className} title={warning}>
      {content}
    </span>
  );
}

export function Ministries() {
  const { data } = useJunta();
  const [tab, setTab] = useState<Tab>("roster");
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
        <RosterView onMinistries={() => setTab("ministries")} />
      ) : tab === "ministries" ? (
        <MinistryList onEdit={setMinistry} />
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

// ---- Escala: one ministry at a time, one row per day ----
function RosterView({ onMinistries }: { onMinistries: () => void }) {
  const { data, act } = useJunta();
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ ministry: Ministry; date: string; slot: number } | null>(
    null,
  );
  const today = localDate();
  const ministries = data.ministries;
  const index = Math.max(
    0,
    ministries.findIndex((m) => m.id === selected),
  );
  const ministry = ministries[index];
  const conflicts = rosterConflicts(data, month);
  // How many conflicting slots each ministry has this month.
  const clashes = (m: Ministry) =>
    datesOn(month, m.weekday).reduce(
      (n, date) =>
        n +
        rosterSlots(data.rosters, m, date).filter((s) =>
          s.some((id) => conflicts.get(date)?.has(id)),
        ).length,
      0,
    );

  if (!ministry)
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

  const dates = datesOn(month, ministry.weekday);
  const next = dates.find((d) => d >= today);
  const count = slotCount(ministry);
  const vacancies = dates.reduce(
    (n, date) => n + rosterSlots(data.rosters, ministry, date).filter((s) => !s.length).length,
    0,
  );
  const named = ministry.roles.length > 0;
  const Icon = ministryIcon(ministry.name);
  const tone = `tone-${index % 6}`;
  const monthClashes = clashes(ministry);

  const fill = () => {
    const changes = autoRoster(data, month).filter((c) => c.ministry_id === ministry.id);
    return act(
      () => saveRosters({ data: { rosters: changes } }),
      "Vagas preenchidas.",
      (d) => withRosters(d, changes),
    );
  };
  const clear = () => {
    const changes = dates.map((date) => ({
      ministry_id: ministry.id,
      date,
      slots: Array.from({ length: count }, () => []),
    }));
    return act(
      () => saveRosters({ data: { rosters: changes } }),
      "Escala do mês limpa.",
      (d) => withRosters(d, changes),
    );
  };
  const share = () => {
    const lines = [`*${ministry.name} · ${monthTitle(month)}*`];
    for (const date of dates) {
      const slots = rosterSlots(data.rosters, ministry, date);
      const day = dateLabel(date, { weekday: "long", day: "numeric", month: "long" });
      if (named) {
        lines.push("", `*${day}*`);
        slots.forEach((s, i) =>
          lines.push(`${slotLabel(ministry, i)}: ${s.length ? namesOf(data, s) : "—"}`),
        );
      } else {
        const names = slots.filter((s) => s.length).map((s) => namesOf(data, s));
        lines.push(`${day}: ${names.length ? names.join(", ") : "—"}`);
      }
    }
    const text = lines.join("\n");
    void navigator.clipboard.writeText(text).then(
      () => toast.success("Escala copiada.", { description: "Cole no grupo do WhatsApp." }),
      () => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener"),
    );
  };

  return (
    <>
      <nav className="min-tabs" aria-label="Ministérios">
        {ministries.map((m, i) => {
          const MIcon = ministryIcon(m.name);
          const n = clashes(m);
          return (
            <button
              key={m.id}
              type="button"
              className={`min-tab tone-${i % 6} ${m.id === ministry.id ? "active" : ""}`}
              onClick={() => setSelected(m.id)}
            >
              <MIcon size={15} />
              {m.name}
              {n > 0 && (
                <span className="min-tab-alert" title={`${n} conflito${n > 1 ? "s" : ""}`}>
                  {n}
                </span>
              )}
            </button>
          );
        })}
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
          <Button variant="outline" size="sm" onClick={share}>
            <Share2 />
            Copiar para WhatsApp
          </Button>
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
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() =>
                      confirm(
                        `Limpar a escala de ${ministry.name} em ${monthTitle(month).toLowerCase()}?`,
                      ) && void clear()
                    }
                  >
                    <Trash2 />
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
                : `${monthClashes} pessoas escaladas em dois lugares no mesmo dia`}
            </strong>
            <ul>
              {dates.flatMap((date) =>
                rosterSlots(data.rosters, ministry, date)
                  .flat()
                  .filter((id) => conflicts.get(date)?.has(id))
                  .map((id) => (
                    <li key={`${date}-${id}`}>
                      {data.volunteers.find((v) => v.id === id)?.name} ·{" "}
                      {dateLabel(date, { day: "numeric", month: "short" }).replace(".", "")}:{" "}
                      {conflicts.get(date)!.get(id)!.join(" e ")}
                    </li>
                  )),
              )}
            </ul>
          </div>
        </div>
      )}

      <div
        className={`rgrid ${tone}`}
        style={{
          gridTemplateColumns: named
            ? `96px repeat(${count}, minmax(0, 1fr))`
            : "96px minmax(0, 1fr)",
        }}
      >
        <div className="rgrid-head rgrid-corner">{monthTitle(month).split(" ")[0]}</div>
        {named ? (
          ministry.roles.map((role) => (
            <div key={role} className="rgrid-head">
              <strong>{role}</strong>
            </div>
          ))
        ) : (
          <div className="rgrid-head">
            <span className="rgrid-icon">
              <Icon size={15} />
            </span>
            <span className="min-w-0">
              <strong>{ministry.name}</strong>
              <small>
                {count} {count === 1 ? "pessoa" : "pessoas"} por{" "}
                {weekdayNames[ministry.weekday]?.toLowerCase().replace("-feira", "")}
              </small>
            </span>
          </div>
        )}
        {dates.map((date) => {
          const slots = rosterSlots(data.rosters, ministry, date);
          const chip = (slot: string[], i: number) => (
            <SlotChip
              key={i}
              ids={slot}
              conflicts={conflicts.get(date)}
              onEdit={data.admin ? () => setEditing({ ministry, date, slot: i }) : undefined}
            />
          );
          return (
            <div
              key={date}
              className={[
                "rgrid-row",
                date === next ? "next" : "",
                date < today ? "past" : "",
              ].join(" ")}
            >
              <div className="rgrid-date">
                <strong>{Number(date.slice(8))}</strong>
                <span className="rgrid-day">
                  {dateLabel(date, { weekday: "short" }).replace(".", "")}
                </span>
                <span className="rgrid-day-long first-cap">
                  {dateLabel(date, { weekday: "long", day: "numeric", month: "long" })}
                </span>
                {date === next && (
                  <span className="rgrid-badge">{date === today ? "Hoje" : "Próximo"}</span>
                )}
              </div>
              {named ? (
                slots.map((slot, i) => (
                  <div key={i} className="rgrid-cell">
                    <span className="rgrid-label">{slotLabel(ministry, i)}</span>
                    <span className="rgrid-slots">{chip(slot, i)}</span>
                  </div>
                ))
              ) : (
                <div className="rgrid-cell plain">
                  <span className="rgrid-slots">{slots.map(chip)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editing && <SlotForm {...editing} onClose={() => setEditing(null)} />}
    </>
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
  for (const m of data.ministries)
    rosterSlots(data.rosters, m, date).forEach((s, i) =>
      s.forEach((id) => {
        if (!(m.id === ministry.id && i === slot))
          servingAt.set(id, m.roles.length ? `${m.name} · ${slotLabel(m, i)}` : m.name);
      }),
    );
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
      description={`${dateLabel(date, { weekday: "long", day: "numeric", month: "long" })}. Marque duas pessoas para uma dupla. Em laranja, quem já serve noutro lugar nesse dia.`}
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
            {busy ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---- Ministérios ----
function MinistryList({ onEdit }: { onEdit: (m: Ministry) => void }) {
  const { data, act } = useJunta();
  if (!data.ministries.length)
    return (
      <Empty title="Nenhum ministério cadastrado">
        {data.admin
          ? "Use “Novo ministério”: nome, dia da semana e quantas pessoas servem por dia."
          : "O administrador ainda não cadastrou ministérios."}
      </Empty>
    );
  return (
    <div className="basket-grid">
      {data.ministries.map((m) => {
        const people = data.volunteers.filter((v) => v.ministry_ids.includes(m.id) && v.active);
        return (
          <article className="basket" key={m.id}>
            <header className="basket-head">
              <div className="min-w-0">
                <h3>{m.name}</h3>
                <p>
                  {m.roles.length
                    ? `${m.roles.length} funções`
                    : `${m.slots} ${m.slots === 1 ? "pessoa" : "pessoas"}`}{" "}
                  por {weekdayNames[m.weekday]?.toLowerCase().replace("-feira", "")}
                  {m.description ? ` · ${m.description}` : ""}
                </p>
                {m.roles.length > 0 && <p className="min-roles">{m.roles.join(" · ")}</p>}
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
                        confirm(`Excluir ${m.name} e as escalas dele?`) &&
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
            <ul className="min-people">
              {people.map((v) => (
                <li key={v.id}>{v.name}</li>
              ))}
              {!people.length && <li className="text-muted-foreground">Ninguém ainda</li>}
            </ul>
            <footer className="basket-foot">
              <span className="help-text">
                <Users size={14} />
                {people.length} {people.length === 1 ? "pessoa" : "pessoas"}
              </span>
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
      weekday: Number(f.get("weekday")),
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
            <select name="weekday" defaultValue={ministry?.weekday ?? 0}>
              {weekdayNames.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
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
  const month = localDate().slice(0, 7);
  const monthName = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const served = new Map<string, number>();
  for (const r of data.rosters)
    if (r.date.startsWith(month))
      for (const id of r.slots.flat()) served.set(id, (served.get(id) ?? 0) + 1);
  const people = data.volunteers
    .filter((v) => v.name.toLowerCase().includes(search.toLowerCase()))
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
      <div className="relative w-full max-w-sm mb-4">
        <Search className="absolute left-3 top-3.5 text-muted-foreground" size={17} />
        <input
          className="search-input pl-10"
          aria-label="Buscar pessoa"
          placeholder="Buscar pessoa"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="mem-list">
        <div className="people-row mem-head">
          <span>Nome</span>
          <span>Ministérios</span>
          <span>Telefone</span>
          <span>Escalas em {monthName}</span>
          <span />
        </div>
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
                  <span key={m.id} className="min-tag">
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
                        confirm(`Excluir ${v.name}? Ela sai também das escalas.`) &&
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
