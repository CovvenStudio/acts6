import { useState, type FormEvent } from "react";
import {
  Plus,
  Pencil,
  CalendarDays,
  Clock,
  Users,
  Sparkles,
  Trash2,
  HandHeart,
  Tags,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Tag, Empty, Modal, Field, Submit } from "./junta-common";
import {
  saveService,
  deleteService,
  saveFunction,
  deleteFunction,
  seedTemplate,
} from "@/lib/junta.functions";
import type { ServiceFunction } from "@/lib/junta-types";
import { juntaTemplate } from "@/lib/junta-template";
import { dateLabel, localDate, type Duty, type Service } from "@/lib/junta-types";
import {
  frequencyOf,
  nextOccurrence,
  recurrenceLabel,
  weekdayNames,
  weekOptions,
  type Frequency,
} from "@/lib/recurrence";

const sections: { frequency: Frequency; title: string; hint: string }[] = [
  { frequency: "weekly", title: "Toda semana", hint: "Cultos e encontros semanais" },
  { frequency: "monthly", title: "Todo mês", hint: "Eventos em uma semana fixa do mês" },
  { frequency: "once", title: "Eventos avulsos", hint: "Acontecem uma única vez" },
];

export function Services() {
  const { data, act } = useJunta();
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const [functionOpen, setFunctionOpen] = useState<ServiceFunction | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const today = localDate();

  async function useTemplate() {
    setBusy(true);
    await act(
      () => seedTemplate(),
      "Cultos e eventos da Junta cadastrados.",
      (d) => {
        const t = juntaTemplate();
        return { ...d, functions: [...d.functions, ...t.functions], services: t.services };
      },
    );
    setBusy(false);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Cultos e eventos</h1>
          <p className="heading-subtitle">
            Quando cada encontro acontece e quem precisa estar de serviço
          </p>
        </div>
        {data.admin && (
          <div className="heading-actions">
            <Button variant="outline" onClick={() => setFunctionOpen("new")}>
              <Plus />
              Nova função
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus />
              Novo culto ou evento
            </Button>
          </div>
        )}
      </div>

      {!data.services.length && (
        <Empty title="Nenhum culto ou evento cadastrado">
          {data.admin ? (
            <>
              Comece com o calendário da Junta: Culto de Adoração e Reunião de Oração aos domingos,
              Curso de Teologia às terças, Dia da Família e Grandes e Miúdos no 1º sábado e Encontro
              de Líderes no 3º sábado. Depois é só ajustar.
              <br />
              <Button className="mt-4" disabled={busy} onClick={useTemplate}>
                <Sparkles />
                {busy ? "Cadastrando…" : "Usar o calendário da Junta"}
              </Button>
            </>
          ) : (
            "O administrador ainda não cadastrou os cultos."
          )}
        </Empty>
      )}

      {sections.map(({ frequency, title, hint }) => {
        const list = data.services
          .filter((s) => frequencyOf(s) === frequency)
          .sort(
            (a, b) =>
              (a.weekday ?? 0) - (b.weekday ?? 0) ||
              (a.week_of_month ?? 0) - (b.week_of_month ?? 0) ||
              a.time.localeCompare(b.time),
          );
        if (!list.length) return null;
        return (
          <section key={frequency} className="mb-10">
            <div className="section-heading">
              <h2>
                <CalendarDays />
                {title}
              </h2>
              <span className="help-text">{hint}</span>
            </div>
            <div className="maintenance-grid">
              {list.map((s) => (
                <ServiceCard key={s.id} service={s} today={today} onEdit={() => setEditing(s)} />
              ))}
            </div>
          </section>
        );
      })}

      {data.functions.length > 0 && (
        <section>
          <div className="section-heading">
            <h2>
              <Tags />
              Funções
            </h2>
            <span className="help-text">
              O que cada pessoa pode fazer na escala. No cadastro do membro você marca as funções
              dele.
            </span>
          </div>
          <div className="table-wrap max-w-xl">
            <table>
              <tbody>
                {data.functions.map((f) => {
                  const people = data.members.filter(
                    (m) => m.active && m.function_ids.includes(f.id),
                  ).length;
                  const usedBy = data.services.filter((sv) => (sv.demands[f.id] ?? 0) > 0).length;
                  return (
                    <tr key={f.id}>
                      <td>
                        <strong>{f.name}</strong>
                      </td>
                      <td className="help-text">
                        {people} {people === 1 ? "membro" : "membros"} · {usedBy}{" "}
                        {usedBy === 1 ? "culto" : "cultos"}
                      </td>
                      {data.admin && (
                        <td className="text-right whitespace-nowrap">
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Renomear"
                            onClick={() => setFunctionOpen(f)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Excluir"
                            onClick={() =>
                              confirm(
                                `Excluir a função “${f.name}”? Ela sai dos membros e dos cultos.`,
                              ) &&
                              act(
                                () => deleteFunction({ data: { id: f.id } }),
                                "Função excluída.",
                                (d) => ({
                                  ...d,
                                  functions: d.functions.filter((x) => x.id !== f.id),
                                  members: d.members.map((m) => ({
                                    ...m,
                                    function_ids: m.function_ids.filter((x) => x !== f.id),
                                  })),
                                  services: d.services.map((sv) => ({
                                    ...sv,
                                    demands: Object.fromEntries(
                                      Object.entries(sv.demands).filter(([k]) => k !== f.id),
                                    ),
                                  })),
                                }),
                              )
                            }
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing && (
        <ServiceForm
          service={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {functionOpen && (
        <Modal
          title={functionOpen === "new" ? "Nova função" : "Renomear função"}
          open
          onClose={() => setFunctionOpen(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name")).trim();
              const current = functionOpen === "new" ? null : functionOpen;
              const ok = await act(
                () => saveFunction({ data: { name, ...(current ? { id: current.id } : {}) } }),
                current ? "Função renomeada." : "Função criada.",
                (d) => ({
                  ...d,
                  functions: current
                    ? d.functions.map((f) => (f.id === current.id ? { ...f, name } : f))
                    : [...d.functions, { id: crypto.randomUUID(), name }],
                }),
              );
              if (ok) setFunctionOpen(null);
            }}
          >
            <Field label="Nome da função">
              <input
                name="name"
                required
                minLength={2}
                defaultValue={functionOpen === "new" ? "" : functionOpen.name}
                placeholder="Ex.: Diácono, Recepção, Som"
              />
            </Field>
            <Submit onCancel={() => setFunctionOpen(null)} />
          </form>
        </Modal>
      )}
    </>
  );
}

function ServiceCard({
  service: s,
  today,
  onEdit,
}: {
  service: Service;
  today: string;
  onEdit: () => void;
}) {
  const { data } = useJunta();
  const next = s.active ? nextOccurrence(s, today) : null;
  const team = Object.entries(s.demands).filter(([, n]) => n > 0);
  return (
    <article className={`maintenance-card ${s.active ? "" : "opacity-60"}`}>
      <div className="flex justify-between items-center gap-2">
        {s.active ? (
          next ? (
            <Tag>
              {next === today
                ? "Hoje"
                : `Próximo: ${dateLabel(next, { weekday: "short", day: "numeric", month: "short" })}`}
            </Tag>
          ) : (
            <Tag tone="neutral">Já aconteceu</Tag>
          )
        ) : (
          <Tag tone="neutral">Inativo</Tag>
        )}
      </div>
      <h3>{s.name}</h3>
      <div className="meta-line">
        <CalendarDays />
        {recurrenceLabel(s)}
        <span>·</span>
        <Clock />
        {s.time}
      </div>

      <div className="mt-4">
        <div className="team-line-title flex items-center gap-1.5">
          <Users size={13} /> Equipe de serviço
        </div>
        {s.fixed_member_id && (
          <div className="team-line">
            <span className="text-sm">Sempre</span>
            <strong className="text-sm">
              {data.members.find((m) => m.id === s.fixed_member_id)?.name ?? "Membro removido"}
            </strong>
          </div>
        )}
        {team.length ? (
          team.map(([id, n]) => (
            <div key={id} className="team-line">
              <span className="text-sm">
                {data.functions.find((f) => f.id === id)?.name ?? "Função removida"}
              </span>
              <strong className="text-sm">
                {n} {n === 1 ? "pessoa" : "pessoas"}
              </strong>
            </div>
          ))
        ) : (
          <p className="help-text mt-2">Ninguém é escalado para este encontro.</p>
        )}
      </div>

      {s.duties.length > 0 && (
        <div className="mt-3">
          <div className="team-line-title flex items-center gap-1.5">
            <HandHeart size={13} /> Responsabilidades
          </div>
          {s.duties.map((d) => (
            <div key={d.id} className="team-line">
              <span className="text-sm">{d.name}</span>
              <Tag tone={d.optional ? "neutral" : ""}>
                {d.optional ? "Quando houver" : "Rodízio"}
              </Tag>
            </div>
          ))}
        </div>
      )}

      {data.admin && (
        <Button variant="outline" className="w-full mt-4" onClick={onEdit}>
          <Pencil />
          Editar
        </Button>
      )}
    </article>
  );
}

function ServiceForm({ service, onClose }: { service: Service | null; onClose: () => void }) {
  const { data, act } = useJunta();
  const [frequency, setFrequency] = useState<Frequency>(service ? frequencyOf(service) : "weekly");
  const [duties, setDuties] = useState<Duty[]>(service?.duties ?? []);
  // Only the functions this culto uses; a new one starts with the first function (e.g. Diácono).
  const [team, setTeam] = useState<{ id: string; count: number }[]>(() => {
    const used = Object.entries(service?.demands ?? {})
      .filter(([id, n]) => n > 0 && data.functions.some((f) => f.id === id))
      .map(([id, count]) => ({ id, count }));
    if (used.length || service) return used;
    const first = data.functions[0];
    return first ? [{ id: first.id, count: 1 }] : [];
  });
  const unused = data.functions.filter((f) => !team.some((t) => t.id === f.id));
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      weekday: frequency === "once" ? null : Number(f.get("weekday")),
      week_of_month: frequency === "monthly" ? Number(f.get("week")) : null,
      event_date: frequency === "once" ? String(f.get("date")) : null,
      time: String(f.get("time")),
      demands: Object.fromEntries(team.filter((t) => t.count > 0).map((t) => [t.id, t.count])),
      duties: duties.map((d) => ({ ...d, name: d.name.trim() })).filter((d) => d.name.length >= 2),
      fixed_member_id: String(f.get("fixed")) || null,
      active: f.get("active") === "on",
    };
    setBusy(true);
    const ok = await act(
      () => saveService({ data: { ...values, ...(service ? { id: service.id } : {}) } }),
      "Culto salvo.",
      (d) => ({
        ...d,
        services: service
          ? d.services.map((s) => (s.id === service.id ? { ...s, ...values } : s))
          : [...d.services, { id: crypto.randomUUID(), skip_dates: [], ...values }],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }

  async function remove() {
    if (!service) return;
    const slots = data.assignments.filter((a) => a.service_id === service.id).length;
    const warning = slots ? ` As ${slots} vaga(s) dele nas escalas também serão apagadas.` : "";
    if (!confirm(`Excluir “${service.name}” de vez?${warning}`)) return;
    setBusy(true);
    const ok = await act(
      () => deleteService({ data: { id: service.id } }),
      "Culto ou evento excluído.",
      (d) => ({
        ...d,
        services: d.services.filter((s) => s.id !== service.id),
        assignments: d.assignments.filter((a) => a.service_id !== service.id),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title={service ? "Editar culto ou evento" : "Novo culto ou evento"}
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Nome">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={service?.name}
            placeholder="Ex.: Culto de Adoração"
          />
        </Field>

        <div className="field">Quando acontece</div>
        <div className="segmented mb-4">
          {(
            [
              ["weekly", "Toda semana"],
              ["monthly", "Uma vez por mês"],
              ["once", "Data única"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="sm"
              className={frequency === id ? "selected" : ""}
              onClick={() => setFrequency(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="form-grid">
          {frequency === "once" ? (
            <Field label="Data">
              <input name="date" type="date" required defaultValue={service?.event_date ?? ""} />
            </Field>
          ) : (
            <>
              {frequency === "monthly" && (
                <Field label="Semana do mês">
                  <select name="week" defaultValue={service?.week_of_month ?? 1}>
                    {weekOptions.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Dia da semana">
                <select name="weekday" defaultValue={service?.weekday ?? 0}>
                  {weekdayNames.map((d, i) => (
                    <option value={i} key={d} className="capitalize">
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <Field label="Horário">
            <input name="time" type="time" required defaultValue={service?.time ?? "10:00"} />
          </Field>
        </div>

        <h3 className="text-sm font-bold mt-6 mb-1">Quem serve</h3>
        <p className="help-text mb-3">Quantas pessoas de cada função são escaladas.</p>
        {team.map((t) => (
          <div key={t.id} className="flex items-center gap-2 mb-2">
            <span className="flex-1 text-sm font-semibold">
              {data.functions.find((f) => f.id === t.id)?.name}
            </span>
            <input
              className="search-input w-20"
              type="number"
              min="1"
              max="50"
              aria-label="Quantidade de pessoas"
              value={t.count}
              onChange={(e) =>
                setTeam((list) =>
                  list.map((x) =>
                    x.id === t.id ? { ...x, count: Number(e.target.value) || 0 } : x,
                  ),
                )
              }
            />
            <span className="help-text w-14">{t.count === 1 ? "pessoa" : "pessoas"}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Remover função"
              onClick={() => setTeam((list) => list.filter((x) => x.id !== t.id))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {!team.length && <p className="help-text mb-2">Ninguém é escalado para este encontro.</p>}
        {data.functions.length ? (
          unused.length > 0 && (
            <select
              className="search-input w-auto"
              aria-label="Adicionar função"
              value=""
              onChange={(e) =>
                e.target.value && setTeam((list) => [...list, { id: e.target.value, count: 1 }])
              }
            >
              <option value="">+ Adicionar função…</option>
              {unused.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )
        ) : (
          <p className="help-text">Cadastre uma função primeiro (botão “Nova função”).</p>
        )}

        {team.length > 0 && (
          <Field label="Sempre a mesma pessoa? (opcional)">
            <select name="fixed" defaultValue={service?.fixed_member_id ?? ""}>
              <option value="">Não, fazer rodízio</option>
              {data.members
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </Field>
        )}

        <h3 className="text-sm font-bold mt-6 mb-1">Responsabilidades</h3>
        <p className="help-text mb-3">
          Tarefas que ficam com uma das pessoas escaladas, em rodízio. Ex.: Oração do ofertório,
          Devocional. Marque “nem sempre” quando ela não acontece toda vez: aí você escolhe na
          escala.
        </p>
        {duties.map((d, i) => (
          <div key={d.id} className="flex items-center gap-2 mb-2">
            <input
              className="search-input flex-1"
              aria-label="Nome da responsabilidade"
              value={d.name}
              placeholder="Ex.: Devocional"
              onChange={(e) =>
                setDuties((list) =>
                  list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                )
              }
            />
            <label className="form-check whitespace-nowrap m-0">
              <input
                type="checkbox"
                checked={d.optional}
                onChange={(e) =>
                  setDuties((list) =>
                    list.map((x, j) => (j === i ? { ...x, optional: e.target.checked } : x)),
                  )
                }
              />
              Nem sempre
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Remover"
              onClick={() => setDuties((list) => list.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setDuties((list) => [...list, { id: crypto.randomUUID(), name: "", optional: false }])
          }
        >
          <Plus />
          Adicionar responsabilidade
        </Button>

        <label className="form-check mt-6">
          <input name="active" type="checkbox" defaultChecked={service?.active ?? true} />
          Ativo (entra na geração das escalas)
        </label>
        <Submit busy={busy} onCancel={onClose} />
        {service && (
          <div className="danger-zone">
            <span>
              Só quer pular um dia? Abra o evento no calendário de Escalas e use “Cancelar neste
              dia”.
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              className="text-destructive hover:text-destructive"
              onClick={remove}
            >
              <Trash2 />
              Excluir culto ou evento
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
