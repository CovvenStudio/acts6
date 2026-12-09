import { useState, type FormEvent } from "react";
import { Plus, Wrench, Package, Pencil, CalendarClock, UserRound, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Tag, Empty, Modal, Field, Submit } from "./junta-common";
import {
  dateLabel,
  localDate,
  type Maintenance as Ticket,
  type MaintenanceStatus,
  type Priority,
  type Asset,
} from "@/lib/junta-types";
import { updateMaintenance, saveAsset } from "@/lib/junta.functions";

const statuses: MaintenanceStatus[] = ["Aberto", "Em andamento", "Concluído"];
const priorities: Priority[] = ["Baixa", "Média", "Alta", "Urgente"];
const priorityTone = (p: Priority) =>
  p === "Urgente" || p === "Alta" ? "danger" : p === "Média" ? "warning" : "neutral";
const statusTone = (s: MaintenanceStatus) =>
  s === "Concluído" ? "" : s === "Em andamento" ? "info" : "warning";

export function MaintenancePage() {
  const { data, setOpenMaintenance } = useJunta();
  const [tab, setTab] = useState<"chamados" | "patrimonio">("chamados");
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [editing, setEditing] = useState<Ticket | null>(null);
  const [assetOpen, setAssetOpen] = useState<Asset | "new" | null>(null);
  const today = localDate();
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
                      <h3>{m.title}</h3>
                      {m.description && <p title={m.description}>{m.description}</p>}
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
                    {data.admin && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="mc-edit"
                        onClick={() => setEditing(m)}
                      >
                        <Pencil />
                        Atualizar
                      </Button>
                    )}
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
      status: String(f.get("status")) as MaintenanceStatus,
      responsible_id: String(f.get("responsible")) || null,
      cost: cost ? Number(cost) : null,
      priority: String(f.get("priority")) as Priority,
      due_date: String(f.get("due")) || null,
    };
    setBusy(true);
    const ok = await act(
      () => updateMaintenance({ data: { id: ticket.id, ...values } }),
      values.status === "Concluído" && ticket.recurrence_months
        ? "Concluído! A próxima manutenção já foi agendada."
        : "Chamado atualizado.",
      (d) => ({
        ...d,
        maintenance: d.maintenance.map((m) =>
          m.id === ticket.id
            ? {
                ...m,
                ...values,
                completed_at: values.status === "Concluído" ? new Date().toISOString() : null,
              }
            : m,
        ),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title="Atualizar chamado" description={ticket.title} open onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field label="Situação">
            <select name="status" defaultValue={ticket.status}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Prioridade">
            <select name="priority" defaultValue={ticket.priority}>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-4" />
        <Field label="Responsável">
          <select name="responsible" defaultValue={ticket.responsible_id ?? ""}>
            <option value="">Sem responsável</option>
            {data.members
              .filter((m) => m.active)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </Field>
        <div className="form-grid">
          <Field label="Data limite">
            <input name="due" type="date" defaultValue={ticket.due_date ?? ""} />
          </Field>
          <Field label="Custo (R$)">
            <input
              name="cost"
              inputMode="decimal"
              defaultValue={ticket.cost ?? ""}
              placeholder="0,00"
            />
          </Field>
        </div>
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
