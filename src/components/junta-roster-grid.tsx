import {
  Baby,
  Car,
  Coffee,
  DoorOpen,
  MonitorSpeaker,
  Music,
  Plus,
  TriangleAlert,
  Users,
} from "lucide-react";
import {
  dateLabel,
  datesOn,
  rosterSlots,
  slotCount,
  type Ministry,
  type Roster,
} from "@/lib/junta-types";

/** An icon that fits the ministry's name. */
export function MinistryIcon({ name, size = 14 }: { name: string; size?: number }) {
  const n = name.toLowerCase();
  const Icon = n.includes("estacion")
    ? Car
    : n.includes("recep") || n.includes("acolh")
      ? DoorOpen
      : n.includes("almoço") || n.includes("café") || n.includes("lanche")
        ? Coffee
        : n.includes("louvor") || n.includes("música")
          ? Music
          : n.includes("infantil") || n.includes("crian")
            ? Baby
            : n.includes("mídia") || n.includes("som") || n.includes("projeç")
              ? MonitorSpeaker
              : Users;
  return <Icon size={size} />;
}

/** One slot: the person (or pair), or a dashed vacancy. */
function SlotChip({
  ids,
  names,
  conflicts,
  onEdit,
}: {
  ids: string[];
  names: Map<string, string>;
  conflicts?: Map<string, string[]> | undefined;
  onEdit?: (() => void) | undefined;
}) {
  const people = ids.filter((id) => names.has(id));
  const clash = people.filter((id) => conflicts?.has(id));
  const warning = clash.length
    ? clash
        .map((id) => `${names.get(id)} também está em: ${conflicts!.get(id)!.join(", ")}`)
        .join("\n")
    : undefined;
  const content = people.length ? (
    <>
      <span className="slot-name">{people.map((id) => names.get(id)).join(" & ")}</span>
      {warning && <TriangleAlert size={12} className="slot-warn" aria-label="Conflito" />}
    </>
  ) : (
    <>
      {onEdit && <Plus size={12} />}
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

interface Column {
  ministry: Ministry;
  slots: number[];
  label: string;
  /** The ministry's name, when the column is one of its roles. */
  group: string | null;
  start: boolean;
}

/**
 * The roster of one or more ministries for a month: one row per day; a column
 * per ministry, or per role when the ministry has named roles.
 */
export function RosterGrid({
  ministries,
  allMinistries,
  rosters,
  names,
  month,
  today,
  conflicts,
  onEdit,
}: {
  ministries: Ministry[];
  /** Every ministry, so each keeps the same color everywhere. */
  allMinistries: Ministry[];
  rosters: Roster[];
  names: Map<string, string>;
  month: string;
  today: string;
  conflicts?: Map<string, Map<string, string[]>> | undefined;
  onEdit?: ((ministry: Ministry, date: string, slot: number) => void) | undefined;
}) {
  const many = ministries.length > 1;
  const columns: Column[] = ministries.flatMap((m) =>
    m.roles.length
      ? m.roles.map((role, i) => ({
          ministry: m,
          slots: [i],
          label: role,
          group: many ? m.name : null,
          start: i === 0,
        }))
      : [
          {
            ministry: m,
            slots: Array.from({ length: slotCount(m) }, (_, i) => i),
            label: m.name,
            group: null,
            start: true,
          },
        ],
  );
  const tone = (m: Ministry) =>
    `tone-${
      Math.max(
        0,
        allMinistries.findIndex((x) => x.id === m.id),
      ) % 6
    }`;
  const dates = [...new Set(ministries.flatMap((m) => datesOn(month, m.weekday)))].sort();
  const next = dates.find((d) => d >= today);

  return (
    <div className="rgrid-scroll">
      <div
        className="rgrid"
        style={{
          gridTemplateColumns: `96px ${columns
            .map(
              (c) =>
                `minmax(${c.slots.length > 1 || !c.ministry.roles.length ? 150 : 120}px, ${c.slots.length > 1 ? Math.max(1.4, c.slots.length) : 1}fr)`,
            )
            .join(" ")}`,
        }}
      >
        <div className="rgrid-head rgrid-corner">{dateLabel(`${month}-15`, { month: "long" })}</div>
        {columns.map((c) => (
          <div
            key={`${c.ministry.id}-${c.label}`}
            className={`rgrid-head ${tone(c.ministry)} ${c.start ? "group-start" : ""}`}
          >
            {c.group === null && !c.ministry.roles.length ? (
              <>
                <span className="rgrid-icon">
                  <MinistryIcon name={c.ministry.name} size={13} />
                </span>
                <span className="min-w-0">
                  <strong>{c.label}</strong>
                  <small>
                    {c.slots.length} {c.slots.length === 1 ? "pessoa" : "pessoas"}
                  </small>
                </span>
              </>
            ) : (
              <span className="min-w-0">
                {c.group && <small className="rgrid-group">{c.group}</small>}
                <strong>{c.label}</strong>
              </span>
            )}
          </div>
        ))}
        {dates.map((date) => (
          <div
            key={date}
            className={["rgrid-row", date === next ? "next" : "", date < today ? "past" : ""].join(
              " ",
            )}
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
            {columns.map((c) => {
              const on = datesOn(month, c.ministry.weekday).includes(date);
              const slots = rosterSlots(rosters, c.ministry, date);
              return (
                <div
                  key={`${c.ministry.id}-${c.label}`}
                  className={`rgrid-cell ${tone(c.ministry)} ${c.start ? "group-start" : ""} ${c.ministry.roles.length ? "role" : "plain"}`}
                >
                  <span className="rgrid-label">
                    <MinistryIcon name={c.ministry.name} size={12} />
                    {c.group ? `${c.group} · ${c.label}` : c.label}
                  </span>
                  <span className="rgrid-slots">
                    {on ? (
                      c.slots.map((i) => (
                        <SlotChip
                          key={i}
                          ids={slots[i] ?? []}
                          names={names}
                          conflicts={conflicts?.get(date)}
                          onEdit={onEdit ? () => onEdit(c.ministry, date, i) : undefined}
                        />
                      ))
                    ) : (
                      <span className="rgrid-off">—</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
