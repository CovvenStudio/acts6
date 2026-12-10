import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  Plus,
  Wrench,
  Package,
  Pencil,
  CalendarClock,
  UserRound,
  Repeat,
  MapPin,
  Tag as TagIcon,
  Phone,
  CircleDollarSign,
  CalendarPlus,
  CheckCircle2,
  UserPen,
  Trash2,
  MessageSquare,
  History,
  SendHorizontal,
  AtSign,
} from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Tag, Empty, Modal, Field, Submit, Avatar } from "./junta-common";
import { RichTextField, MarkdownText } from "./rich-text";
import { markdownPlain } from "@/lib/markdown";
import {
  dateLabel,
  localDate,
  ticketChanges,
  type Maintenance as Ticket,
  type MaintenanceStatus,
  type Priority,
  type Asset,
  type Member,
  type TicketComment,
} from "@/lib/junta-types";
import {
  updateMaintenance,
  saveAsset,
  deleteMaintenance,
  completeMaintenance,
  commentMaintenance,
  editMaintenanceComment,
  deleteMaintenanceComment,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm } from "@/lib/confirm";

const statuses: MaintenanceStatus[] = ["Aberto", "Em andamento", "Concluído"];
const priorities: Priority[] = ["Baixa", "Média", "Alta", "Urgente"];
const priorityTone = (p: Priority) =>
  p === "Urgente" || p === "Alta" ? "danger" : p === "Média" ? "warning" : "neutral";
const statusTone = (s: MaintenanceStatus) =>
  s === "Concluído" ? "" : s === "Em andamento" ? "info" : "warning";

/** Quick "Concluir": admins and the ticket's responsible. */
function useCompleteTicket() {
  const { data, act } = useJunta();
  const can = (m: Ticket) =>
    m.status !== "Concluído" &&
    (data.admin ||
      Boolean(
        m.responsible_id &&
        data.members.find((x) => x.id === m.responsible_id)?.user_id === data.userId,
      ));
  const complete = (m: Ticket) =>
    act(
      () => completeMaintenance({ data: { id: m.id } }),
      m.recurrence_months
        ? "Chamado concluído! A próxima manutenção já foi agendada."
        : "Chamado concluído.",
      (d) => ({
        ...d,
        maintenance: d.maintenance.map((x) =>
          x.id === m.id
            ? {
                ...x,
                status: "Concluído" as const,
                completed_at: new Date().toISOString(),
                history: [
                  ...(x.history ?? []),
                  {
                    at: new Date().toISOString(),
                    by: d.profile.name || "Você",
                    changes: [{ field: "Situação", from: x.status, to: "Concluído" }],
                  },
                ],
              }
            : x,
        ),
      }),
    );
  return { can, complete };
}

export function MaintenancePage() {
  const { data, setOpenMaintenance } = useJunta();
  const done = useCompleteTicket();
  const [tab, setTab] = useState<"chamados" | "patrimonio">("chamados");
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [editing, setEditing] = useState<Ticket | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [assetOpen, setAssetOpen] = useState<Asset | "new" | null>(null);
  const today = localDate();
  // A notification links to /manutencoes?chamado=<id>: open that ticket (also when already here).
  const navigate = useNavigate();
  const linked = useRouterState({
    select: (s) => (s.location.search as Record<string, unknown>)["chamado"],
  });
  useEffect(() => {
    if (typeof linked === "string" && data.maintenance.some((m) => m.id === linked)) {
      setTab("chamados");
      setViewing(linked);
    }
    // Only when the link changes, not on every data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);
  const closeTicket = () => {
    setViewing(null);
    if (linked)
      void navigate({ href: window.location.pathname, replace: true, resetScroll: false });
  };
  const tickets = data.maintenance.filter(
    (m) =>
      filter === "all" || (filter === "done" ? m.status === "Concluído" : m.status !== "Concluído"),
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Manutenções</h1>
          <p className="heading-subtitle">Chamados e patrimônio do templo</p>
        </div>
        <div className="heading-actions">
          {data.admin && tab === "patrimonio" && (
            <Button variant="outline" onClick={() => setAssetOpen("new")}>
              <Plus />
              Novo item
            </Button>
          )}
          <Button onClick={() => setOpenMaintenance(true)}>
            <Plus />
            Abrir chamado
          </Button>
        </div>
      </div>
      <div className="filter-bar">
        <div className="segmented">
          <Button
            variant="ghost"
            size="sm"
            className={tab === "chamados" ? "selected" : ""}
            onClick={() => setTab("chamados")}
          >
            <Wrench />
            Chamados
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={tab === "patrimonio" ? "selected" : ""}
            onClick={() => setTab("patrimonio")}
          >
            <Package />
            Patrimônio
          </Button>
        </div>
        {tab === "chamados" && (
          <div className="segmented">
            {(
              [
                ["open", "Abertos"],
                ["done", "Concluídos"],
                ["all", "Todos"],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                variant="ghost"
                size="sm"
                className={filter === id ? "selected" : ""}
                onClick={() => setFilter(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {tab === "chamados" ? (
        tickets.length ? (
          <div className="maintenance-grid">
            {tickets.map((m) => {
              const asset = data.assets.find((a) => a.id === m.asset_id);
              const responsible = data.members.find((x) => x.id === m.responsible_id);
              const overdue = m.status !== "Concluído" && m.due_date !== null && m.due_date < today;
              return (
                <article className="maintenance-card" key={m.id}>
                  <div className="mc-head">
                    <span className="mc-icon">
                      <Wrench size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3>
                        <button type="button" className="mc-open" onClick={() => setViewing(m.id)}>
                          {m.title}
                        </button>
                      </h3>
                      {m.description && <p>{markdownPlain(m.description)}</p>}
                    </div>
                  </div>
                  <div className="mc-meta">
                    <span>
                      <Package />
                      {asset ? `${asset.name} · ${asset.location}` : "Igreja"}
                    </span>
                    <span className={overdue ? "late" : ""}>
                      <CalendarClock />
                      {m.due_date ? dateLabel(m.due_date) : "Sem prazo"}
                    </span>
                    <span>
                      <UserRound />
                      {responsible ? responsible.name : "Sem responsável"}
                    </span>
                    {m.recurrence_months && (
                      <span>
                        <Repeat />A cada {m.recurrence_months}{" "}
                        {m.recurrence_months === 1 ? "mês" : "meses"}
                      </span>
                    )}
                  </div>
                  <div className="maintenance-card-foot">
                    <div className="flex flex-wrap gap-1">
                      <Tag tone={statusTone(m.status)}>
                        {m.status}
                        {m.cost !== null ? ` · R$ ${m.cost.toFixed(2).replace(".", ",")}` : ""}
                      </Tag>
                      {overdue && <Tag tone="danger">Atrasada</Tag>}
                      <Tag tone={priorityTone(m.priority)}>{m.priority}</Tag>
                    </div>
                    <div className="mc-actions">
                      {done.can(m) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mc-edit mc-done"
                          onClick={() => void done.complete(m)}
                        >
                          <CheckCircle2 />
                          Concluir
                        </Button>
                      )}
                      {data.admin && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mc-edit"
                          onClick={() => setEditing(m)}
                        >
                          <Pencil />
                          Editar
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty title={filter === "done" ? "Nenhum chamado concluído" : "Tudo em dia"}>
            Abra um chamado quando algo precisar de cuidado.
          </Empty>
        )
      ) : data.assets.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Local</th>
                <th>Categoria</th>
                <th>Chamados abertos</th>
                {data.admin && <th />}
              </tr>
            </thead>
            <tbody>
              {data.assets.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.name}</strong>
                    {a.notes && <div className="help-text">{a.notes}</div>}
                  </td>
                  <td>{a.location}</td>
                  <td>{a.category}</td>
                  <td>
                    {
                      data.maintenance.filter(
                        (m) => m.asset_id === a.id && m.status !== "Concluído",
                      ).length
                    }
                  </td>
                  {data.admin && (
                    <td className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Editar item"
                        onClick={() => setAssetOpen(a)}
                      >
                        <Pencil />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nenhum item cadastrado">
          {data.admin
            ? "Cadastre os bens da igreja para vincular aos chamados."
            : "O administrador ainda não cadastrou itens."}
        </Empty>
      )}

      <TicketSheet
        ticket={data.maintenance.find((m) => m.id === viewing) ?? null}
        onClose={closeTicket}
        onEdit={(m) => {
          closeTicket();
          setEditing(m);
        }}
      />
      {editing && <UpdateTicket ticket={editing} onClose={() => setEditing(null)} />}
      {assetOpen && (
        <AssetForm
          asset={assetOpen === "new" ? null : assetOpen}
          onClose={() => setAssetOpen(null)}
        />
      )}
    </>
  );
}

function UpdateTicket({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cost = String(f.get("cost")).replace(",", ".");
    const values = {
      title: String(f.get("title")).trim(),
      description: String(f.get("description")).trim(),
      asset_id: String(f.get("asset")) || null,
      recurrence_months: Number(f.get("recurrence")) || null,
      status: String(f.get("status")) as MaintenanceStatus,
      responsible_id: String(f.get("responsible")) || null,
      cost: cost ? Number(cost) : null,
      priority: String(f.get("priority")) as Priority,
      due_date: String(f.get("due")) || null,
    };
    const changes = ticketChanges(
      ticket,
      values,
      (kind, id) => (kind === "asset" ? data.assets : data.members).find((x) => x.id === id)?.name,
    );
    if (!changes.length) {
      onClose();
      return;
    }
    setBusy(true);
    const ok = await act(
      () => updateMaintenance({ data: { id: ticket.id, ...values } }),
      values.status === "Concluído" && ticket.status !== "Concluído" && values.recurrence_months
        ? "Concluído! A próxima manutenção já foi agendada."
        : "Chamado atualizado.",
      (d) => ({
        ...d,
        maintenance: d.maintenance.map((m) =>
          m.id === ticket.id
            ? {
                ...m,
                ...values,
                completed_at:
                  values.status === "Concluído"
                    ? (m.completed_at ?? new Date().toISOString())
                    : null,
                history: [
                  ...(m.history ?? []),
                  {
                    at: new Date().toISOString(),
                    by: d.profile.name || "Você",
                    changes,
                  },
                ],
              }
            : m,
        ),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title="Editar chamado" description={ticket.title} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Título">
          <input name="title" required minLength={3} defaultValue={ticket.title} />
        </Field>
        <RichTextField
          label="Descrição"
          name="description"
          defaultValue={ticket.description}
          placeholder="Descreva o problema ou a manutenção"
        />
        <Field label="Item / patrimônio">
          <Select name="asset" defaultValue={ticket.asset_id ?? ""}>
            <option value="">Sem item relacionado</option>
            {data.assets.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name} · {a.location}
              </option>
            ))}
          </Select>
        </Field>
        <div className="form-grid">
          <Field label="Situação">
            <Select name="status" defaultValue={ticket.status}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Prioridade">
            <Select name="priority" defaultValue={ticket.priority}>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-4" />
        <Field label="Responsável">
          <Select name="responsible" defaultValue={ticket.responsible_id ?? ""}>
            <option value="">Sem responsável</option>
            {data.members
              .filter((m) => m.active || m.id === ticket.responsible_id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </Select>
        </Field>
        <div className="form-grid">
          <Field label="Data limite">
            <input name="due" type="date" defaultValue={ticket.due_date ?? ""} />
          </Field>
          <Field label="Repetir a cada (meses)">
            <input
              name="recurrence"
              type="number"
              min="1"
              defaultValue={ticket.recurrence_months ?? ""}
              placeholder="Não repete"
            />
          </Field>
        </div>
        <div className="mt-4" />
        <Field label="Custo (R$)">
          <input
            name="cost"
            inputMode="decimal"
            defaultValue={ticket.cost ?? ""}
            placeholder="0,00"
          />
        </Field>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function AssetForm({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  const { act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")),
      location: String(f.get("location")),
      category: String(f.get("category")),
      notes: String(f.get("notes")),
    };
    setBusy(true);
    const ok = await act(
      () => saveAsset({ data: { ...values, ...(asset ? { id: asset.id } : {}) } }),
      "Item salvo.",
      (d) => ({
        ...d,
        assets: asset
          ? d.assets.map((a) => (a.id === asset.id ? { ...a, ...values } : a))
          : [...d.assets, { ...values, id: crypto.randomUUID(), photo_url: null }],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={asset ? "Editar item" : "Novo item do patrimônio"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nome">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={asset?.name}
            placeholder="Ex.: Ar-condicionado do templo"
          />
        </Field>
        <div className="form-grid">
          <Field label="Local">
            <input
              name="location"
              required
              minLength={2}
              defaultValue={asset?.location ?? "Templo"}
            />
          </Field>
          <Field label="Categoria">
            <input
              name="category"
              defaultValue={asset?.category ?? "Outros"}
              list="asset-categories"
            />
          </Field>
        </div>
        <datalist id="asset-categories">
          {[
            "Ar-condicionado",
            "Som",
            "Elétrica",
            "Hidráulica",
            "Mobiliário",
            "Limpeza",
            "Outros",
          ].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="mt-4" />
        <Field label="Observações">
          <textarea name="notes" defaultValue={asset?.notes} />
        </Field>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

const daysBetween = (a: string, b: string) =>
  Math.round(
    (new Date(`${b.slice(0, 10)}T12:00:00`).getTime() -
      new Date(`${a.slice(0, 10)}T12:00:00`).getTime()) /
      86_400_000,
  );

/** Everything about one ticket, in a panel on the right. */
function TicketSheet({
  ticket: m,
  onClose,
  onEdit,
}: {
  ticket: Ticket | null;
  onClose: () => void;
  onEdit: (m: Ticket) => void;
}) {
  const { data, act } = useJunta();
  const [pane, setPane] = useState<"comments" | "history">("comments");
  const today = localDate();
  const comments = m?.comments ?? [];
  const canDelete = Boolean(m && (data.admin || m.owner_id === data.userId));
  const done = useCompleteTicket();
  const remove = async () => {
    if (!m || !(await askConfirm(`Excluir o chamado “${m.title}”? Isso não pode ser desfeito.`)))
      return;
    const ok = await act(
      () => deleteMaintenance({ data: { id: m.id } }),
      "Chamado excluído.",
      (d) => ({ ...d, maintenance: d.maintenance.filter((x) => x.id !== m.id) }),
    );
    if (ok) onClose();
  };
  const asset = m ? data.assets.find((a) => a.id === m.asset_id) : undefined;
  const responsible = m ? data.members.find((x) => x.id === m.responsible_id) : undefined;
  const owner = m ? data.members.find((x) => x.user_id === m.owner_id) : undefined;
  const overdue = Boolean(m && m.status !== "Concluído" && m.due_date && m.due_date < today);
  const dueNote = (due: string) => {
    if (m?.status === "Concluído") return "";
    const d = daysBetween(today, due);
    return d === 0
      ? " · hoje"
      : d > 0
        ? ` · em ${d} ${d === 1 ? "dia" : "dias"}`
        : ` · venceu há ${-d} ${d === -1 ? "dia" : "dias"}`;
  };
  return (
    <Sheet open={m !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="ticket-sheet">
        {m && (
          <>
            <div className="ts-head">
              <span className="mc-icon">
                <Wrench size={14} />
              </span>
              <span className="ts-eyebrow">Chamado</span>
            </div>
            <SheetTitle className="ts-title">{m.title}</SheetTitle>
            <div className="flex flex-wrap gap-1">
              <Tag tone={statusTone(m.status)}>{m.status}</Tag>
              {overdue && <Tag tone="danger">Atrasada</Tag>}
              <Tag tone={priorityTone(m.priority)}>Prioridade {m.priority.toLowerCase()}</Tag>
            </div>
            <SheetDescription asChild>
              {m.description.trim() ? (
                <div className="ts-desc">
                  <MarkdownText text={m.description} />
                </div>
              ) : (
                <p className="ts-desc">Sem descrição.</p>
              )}
            </SheetDescription>

            <dl className="ts-list">
              <div>
                <dt>
                  <Package />
                  Item
                </dt>
                <dd>{asset?.name ?? "Igreja (sem item)"}</dd>
              </div>
              {asset && (
                <>
                  <div>
                    <dt>
                      <MapPin />
                      Local
                    </dt>
                    <dd>{asset.location || "—"}</dd>
                  </div>
                  <div>
                    <dt>
                      <TagIcon />
                      Categoria
                    </dt>
                    <dd>{asset.category || "—"}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>
                  <CalendarClock />
                  Prazo
                </dt>
                <dd className={overdue ? "late" : ""}>
                  {m.due_date
                    ? `${dateLabel(m.due_date, { day: "numeric", month: "long", year: "numeric" })}${dueNote(m.due_date)}`
                    : "Sem prazo definido"}
                </dd>
              </div>
              <div>
                <dt>
                  <UserRound />
                  Responsável
                </dt>
                <dd>
                  {responsible ? (
                    <>
                      {responsible.name}
                      {responsible.phone && (
                        <a className="ts-phone" href={`tel:${responsible.phone}`}>
                          <Phone />
                          {responsible.phone}
                        </a>
                      )}
                    </>
                  ) : (
                    "Sem responsável"
                  )}
                </dd>
              </div>
              {m.recurrence_months && (
                <div>
                  <dt>
                    <Repeat />
                    Repetição
                  </dt>
                  <dd>
                    A cada {m.recurrence_months} {m.recurrence_months === 1 ? "mês" : "meses"}
                  </dd>
                </div>
              )}
              {m.cost !== null && (
                <div>
                  <dt>
                    <CircleDollarSign />
                    Custo
                  </dt>
                  <dd>R$ {m.cost.toFixed(2).replace(".", ",")}</dd>
                </div>
              )}
              <div>
                <dt>
                  <CalendarPlus />
                  Aberto em
                </dt>
                <dd>
                  {dateLabel(m.created_at.slice(0, 10), {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </dd>
              </div>
              {owner && (
                <div>
                  <dt>
                    <UserPen />
                    Aberto por
                  </dt>
                  <dd>{owner.name}</dd>
                </div>
              )}
              {m.completed_at && (
                <div>
                  <dt>
                    <CheckCircle2 />
                    Concluído em
                  </dt>
                  <dd>
                    {dateLabel(m.completed_at.slice(0, 10), {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </dd>
                </div>
              )}
            </dl>

            {asset?.notes && (
              <div className="ts-note">
                <strong>Sobre o item</strong>
                <p>{asset.notes}</p>
              </div>
            )}

            {(m.before_photos.length > 0 || m.after_photos.length > 0) && (
              <div className="ts-photos">
                {(
                  [
                    ["Antes", m.before_photos],
                    ["Depois", m.after_photos],
                  ] as const
                ).map(
                  ([label, photos]) =>
                    photos.length > 0 && (
                      <div key={label}>
                        <strong>{label}</strong>
                        <div className="ts-photo-grid">
                          {photos.map((src) => (
                            <a key={src} href={src} target="_blank" rel="noreferrer">
                              <img src={src} alt={`${label}: ${m.title}`} loading="lazy" />
                            </a>
                          ))}
                        </div>
                      </div>
                    ),
                )}
              </div>
            )}

            <div className="segmented ts-tabs">
              <Button
                variant="ghost"
                size="sm"
                className={pane === "comments" ? "selected" : ""}
                onClick={() => setPane("comments")}
              >
                <MessageSquare />
                Comentários
                {comments.length > 0 && <span className="ts-count">{comments.length}</span>}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={pane === "history" ? "selected" : ""}
                onClick={() => setPane("history")}
              >
                <History />
                Histórico
              </Button>
            </div>

            {pane === "comments" ? (
              <TicketComments key={m.id} ticket={m} />
            ) : (
              <div className="ts-history">
                <ol>
                  {[...(m.history ?? [])].reverse().map((h, i) => (
                    <li key={i}>
                      <div className="ts-when">
                        <b>{h.by}</b> editou ·{" "}
                        {new Date(h.at).toLocaleString("pt-BR", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      <ul>
                        {h.changes.map((c) => (
                          <li key={c.field}>
                            <span className="ts-field">{c.field}</span>
                            {c.field === "Descrição" ? (
                              <span className="ts-to">alterada</span>
                            ) : (
                              <>
                                <s>{c.from}</s>
                                <span aria-hidden="true">→</span>
                                <span className="ts-to">{c.to}</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                  <li>
                    <div className="ts-when">
                      <b>{owner?.name ?? "Alguém"}</b> abriu o chamado ·{" "}
                      {dateLabel(m.created_at.slice(0, 10), {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </div>
                  </li>
                </ol>
              </div>
            )}

            {(canDelete || data.admin || done.can(m)) && (
              <div className="ts-foot">
                {canDelete && (
                  <Button variant="ghost" className="ts-delete" onClick={remove}>
                    <Trash2 />
                    Excluir
                  </Button>
                )}
                {done.can(m) && (
                  <Button variant="outline" onClick={() => void done.complete(m)}>
                    <CheckCircle2 />
                    Concluir
                  </Button>
                )}
                {data.admin && (
                  <Button onClick={() => onEdit(m)}>
                    <Pencil />
                    Editar chamado
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Comment text with the @mentions highlighted. */
function CommentText({ text, names }: { text: string; names: string[] }) {
  if (!names.length) return <>{text}</>;
  const re = new RegExp(`(@(?:${names.map(escapeRe).join("|")}))`, "g");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 ? (
          <span key={i} className="mention">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** Text box with @mentions, used to write a new comment and to edit one. */
function CommentComposer({
  initial = "",
  initialMentions = [],
  submitLabel,
  onSubmit,
  onCancel,
  autoFocus = false,
}: {
  initial?: string;
  initialMentions?: string[];
  submitLabel: string;
  onSubmit: (text: string, mentions: string[]) => Promise<boolean>;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const { data } = useJunta();
  const [text, setText] = useState(initial);
  const [picked, setPicked] = useState<Member[]>(() =>
    data.members.filter((x) => initialMentions.includes(x.id)),
  );
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const people = data.members.filter((x) => x.active && x.user_id !== data.userId);
  const matches =
    query === null
      ? []
      : people
          .filter((x) =>
            plain(x.name)
              .split(/\s+/)
              .some((w) => w.startsWith(plain(query))),
          )
          .slice(0, 6);

  function track(value: string, caret: number) {
    setText(value);
    const found = /(?:^|\s)@([\p{L}]*)$/u.exec(value.slice(0, caret));
    setQuery(found ? (found[1] ?? "") : null);
    setActive(0);
  }
  function pick(member: Member) {
    const el = box.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@[\p{L}]*$/u, `@${member.name} `);
    setText(before + text.slice(caret));
    setQuery(null);
    setPicked((p) => (p.some((x) => x.id === member.id) ? p : [...p, member]));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }
  function startMention() {
    const el = box.current;
    const caret = el?.selectionStart ?? text.length;
    const lead = caret > 0 && !/\s/.test(text[caret - 1] ?? "") ? " @" : "@";
    track(text.slice(0, caret) + lead + text.slice(caret), caret + lead.length);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret + lead.length, caret + lead.length);
    });
  }
  function keys(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (matches.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => (a + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(matches[active] ?? matches[0]!);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setQuery(null);
        return;
      }
    }
    if (e.key === "Escape" && onCancel) {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void send();
    }
  }
  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    const mentions = picked.filter((x) => body.includes(`@${x.name}`)).map((x) => x.id);
    setBusy(true);
    const ok = await onSubmit(body, mentions);
    setBusy(false);
    if (ok && !onCancel) {
      setText("");
      setPicked([]);
      setQuery(null);
    }
  }

  return (
    <div className="ts-compose">
      {matches.length > 0 && (
        <ul className="mention-list" role="listbox" aria-label="Mencionar">
          {matches.map((x, i) => (
            <li key={x.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                className={i === active ? "active" : ""}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(x);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <Avatar name={x.name} photo={x.photo_url} />
                <span>{x.name}</span>
                {!x.user_id && <small>sem conta</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={box}
        value={text}
        rows={2}
        maxLength={2000}
        autoFocus={autoFocus}
        placeholder="Escreva um comentário… use @ para marcar alguém"
        aria-label="Comentário"
        onChange={(e) => track(e.target.value, e.target.selectionStart)}
        onKeyDown={keys}
        onClick={(e) => track(text, e.currentTarget.selectionStart)}
        onBlur={() => setQuery(null)}
      />
      <div className="ts-compose-bar">
        <Button type="button" variant="ghost" size="sm" onClick={startMention}>
          <AtSign />
          Marcar
        </Button>
        <div className="flex gap-1">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancelar
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => void send()}
            disabled={!text.trim() || busy || text.trim() === initial.trim()}
          >
            <SendHorizontal />
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function TicketComments({ ticket }: { ticket: Ticket }) {
  const { data, act } = useJunta();
  const [editing, setEditing] = useState<string | null>(null);
  // Newest on top.
  const comments = [...(ticket.comments ?? [])].reverse();
  const memberName = (id: string) => data.members.find((x) => x.id === id)?.name;
  const mapComments = (
    d: typeof data,
    fn: (list: TicketComment[]) => TicketComment[],
  ): typeof data => ({
    ...d,
    maintenance: d.maintenance.map((x) =>
      x.id === ticket.id ? { ...x, comments: fn(x.comments ?? []) } : x,
    ),
  });
  const sentMessage = (n: number) =>
    n
      ? `${n === 1 ? "A pessoa marcada vai" : "As pessoas marcadas vão"} ser avisada${n === 1 ? "" : "s"}.`
      : "";

  const add = (text: string, mentions: string[]) =>
    act(
      () => commentMaintenance({ data: { id: ticket.id, text, mentions } }),
      `Comentário enviado. ${sentMessage(mentions.length)}`.trim(),
      (d) =>
        mapComments(d, (list) => [
          ...list,
          {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            by: d.profile.name || "Você",
            by_user_id: d.userId,
            text,
            mentions,
          },
        ]),
    );
  const save = (c: TicketComment) => async (text: string, mentions: string[]) => {
    const ok = await act(
      () => editMaintenanceComment({ data: { id: ticket.id, commentId: c.id, text, mentions } }),
      "Comentário editado.",
      (d) =>
        mapComments(d, (list) =>
          list.map((x) =>
            x.id === c.id ? { ...x, text, mentions, edited_at: new Date().toISOString() } : x,
          ),
        ),
    );
    if (ok) setEditing(null);
    return ok;
  };
  const remove = (c: TicketComment) =>
    void askConfirm("Excluir este comentário?").then(
      (ok) =>
        ok &&
        act(
          () => deleteMaintenanceComment({ data: { id: ticket.id, commentId: c.id } }),
          "Comentário excluído.",
          (d) => mapComments(d, (list) => list.filter((x) => x.id !== c.id)),
        ),
    );

  return (
    <div className="ts-comments">
      <CommentComposer submitLabel="Comentar" onSubmit={add} />
      {comments.length ? (
        <ol>
          {comments.map((c) => {
            const author = data.members.find((x) => x.user_id === c.by_user_id);
            const mine = c.by_user_id === data.userId;
            return (
              <li key={c.id}>
                <Avatar name={c.by} photo={author?.photo_url} />
                <div>
                  <div className="ts-when">
                    <b>{c.by}</b> ·{" "}
                    {new Date(c.at).toLocaleString("pt-BR", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {c.edited_at && <span className="ts-edited"> · editado</span>}
                    {editing !== c.id && (mine || data.admin) && (
                      <span className="ts-c-actions">
                        {mine && (
                          <button type="button" onClick={() => setEditing(c.id)}>
                            Editar
                          </button>
                        )}
                        <button type="button" className="danger" onClick={() => void remove(c)}>
                          Excluir
                        </button>
                      </span>
                    )}
                  </div>
                  {editing === c.id ? (
                    <CommentComposer
                      initial={c.text}
                      initialMentions={c.mentions}
                      submitLabel="Salvar"
                      autoFocus
                      onSubmit={save(c)}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <p>
                      <CommentText
                        text={c.text}
                        names={c.mentions.map(memberName).filter((n): n is string => Boolean(n))}
                      />
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="ts-empty">
          Nenhum comentário ainda. Pergunte algo ou marque alguém com @ para avisar.
        </p>
      )}
    </div>
  );
}
