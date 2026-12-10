import { useState, type FormEvent } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Field, Modal, Submit } from "./junta-common";
import { RichTextField } from "./rich-text";
import { findMe, localDate, monthLabel } from "@/lib/junta-types";
import { saveAvailability, saveMaintenance } from "@/lib/junta.functions";
import { Select } from "./select";
import { Busy } from "./loader";
export function GlobalForms() {
  const { data, act, openAvailability, setOpenAvailability, openMaintenance, setOpenMaintenance } =
    useJunta();
  const myMemberId = findMe(data)?.id;
  const [month, setMonth] = useState(localDate().slice(0, 7)),
    [selected, setSelected] = useState<string[]>([]),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(false);
  const [y, m] = month.split("-").map(Number),
    first = new Date(y ?? 2026, (m ?? 1) - 1, 1).getDay(),
    days = new Date(y ?? 2026, m ?? 1, 0).getDate();
  async function unavailable(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await act(
      () => saveAvailability({ data: { dates: selected, reason, remove } }),
      "Indisponibilidades atualizadas.",
      (d) => ({
        ...d,
        availability: remove
          ? d.availability.filter((a) => !(a.user_id === d.userId && selected.includes(a.date)))
          : [
              ...d.availability.filter(
                (a) => !(a.user_id === d.userId && selected.includes(a.date)),
              ),
              ...selected.map((date) => ({
                id: crypto.randomUUID(),
                date,
                reason,
                user_id: d.userId,
              })),
            ],
      }),
    );
    setBusy(false);
    if (ok) {
      setOpenAvailability(false);
      setSelected([]);
    }
  }
  async function maintenance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      title: String(f.get("title")),
      description: String(f.get("description")),
      asset_id: String(f.get("asset")) || null,
      priority: String(f.get("priority")) as "Baixa" | "Média" | "Alta" | "Urgente",
      due_date: String(f.get("due")) || null,
      recurrence_months: Number(f.get("recurrence")) || null,
      responsible_id: String(f.get("responsible")) || null,
    };
    setBusy(true);
    const ok = await act(
      () => saveMaintenance({ data: values }),
      "Chamado aberto com sucesso.",
      (d) => ({
        ...d,
        maintenance: [
          {
            ...values,
            id: crypto.randomUUID(),
            owner_id: d.userId,
            status: "Aberto",
            before_photos: [],
            after_photos: [],
            cost: null,
            created_at: new Date().toISOString(),
            completed_at: null,
          },
          ...d.maintenance,
        ],
      }),
    );
    setBusy(false);
    if (ok) setOpenMaintenance(false);
  }
  return (
    <>
      <Modal
        title="Marcar indisponibilidade"
        description="Minha disponibilidade"
        open={openAvailability}
        onClose={() => setOpenAvailability(false)}
      >
        <form onSubmit={unavailable}>
          <Field label="Mês">
            <input
              type="month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setSelected([]);
              }}
              required
            />
          </Field>
          <h3 className="first-cap text-sm mb-3">{monthLabel(month)}</h3>
          <div className="availability-grid">
            {["D", "S", "T", "Q", "Q", "S", "S"].map((v, i) => (
              <span key={i} className="text-center text-xs text-muted-foreground mb-2">
                {v}
              </span>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <span key={`blank${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, "0")}`,
                saved = data.availability.some((a) => a.user_id === data.userId && a.date === date);
              return (
                <Button
                  key={date}
                  variant="ghost"
                  title={saved ? "Já indisponível" : date}
                  type="button"
                  className={`availability-day ${selected.includes(date) ? "chosen" : saved ? "bg-secondary" : ""}`}
                  onClick={() =>
                    setSelected((v) =>
                      v.includes(date) ? v.filter((d) => d !== date) : [...v, date],
                    )
                  }
                >
                  {i + 1}
                </Button>
              );
            })}
          </div>
          <div className="help-text my-3">
            <CalendarDays size={14} className="inline mr-1" />
            {selected.length} {selected.length === 1 ? "data selecionada" : "datas selecionadas"}
          </div>
          <Field label="Motivo (opcional)">
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: viagem em família"
            />
          </Field>
          <label className="form-check">
            <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
            Remover indisponibilidade das datas selecionadas
          </label>
          <div className="dialog-submit">
            <Button type="button" variant="outline" onClick={() => setOpenAvailability(false)}>
              Cancelar
            </Button>
            <Button disabled={!selected.length || busy}>
              {busy ? <Busy>Salvando…</Busy> : "Confirmar datas"}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        title="Abrir chamado de manutenção"
        open={openMaintenance}
        onClose={() => setOpenMaintenance(false)}
      >
        <form onSubmit={maintenance}>
          <Field label="Título">
            <input name="title" required minLength={3} placeholder="O que precisa de cuidado?" />
          </Field>
          <RichTextField
            label="Descrição"
            name="description"
            placeholder="Descreva o problema ou a manutenção"
          />
          <Field label="Item / patrimônio">
            <Select name="asset">
              <option value="">Sem item relacionado</option>
              {data.assets.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name} · {a.location}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Responsável (opcional)">
            <Select name="responsible" defaultValue="">
              <option value="">Definir depois</option>
              {data.members
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === myMemberId ? `${m.name} (você)` : m.name}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="form-grid">
            <Field label="Prioridade">
              <Select name="priority" defaultValue="Média">
                {["Baixa", "Média", "Alta", "Urgente"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
            <Field label="Data limite">
              <input name="due" type="date" />
            </Field>
          </div>
          <Field label="Repetir a cada (meses, opcional)">
            <input name="recurrence" type="number" min="1" placeholder="Ex.: 3" />
          </Field>
          <Submit busy={busy} label="Abrir chamado" onCancel={() => setOpenMaintenance(false)} />
        </form>
      </Modal>
    </>
  );
}
