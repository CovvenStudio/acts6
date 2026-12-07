import { useState, type FormEvent } from "react";
import { Plus, Search, Mail, Pencil, Users, Church } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Avatar, Tag, Empty, Modal, Field, Submit } from "./junta-common";
import { saveMember, saveService, saveFunction } from "@/lib/junta.functions";
import { toast } from "sonner";
import type { Member, Service } from "@/lib/junta-types";
function invite(m: Member) {
  const text = `Olá, ${m.name.split(" ")[0]}! Você foi cadastrado(a) no acts6, o app da Junta Diaconal. Para acessar, entre com a conta Google do e-mail ${m.email} em ${window.location.origin}/entrar`;
  const phone = m.phone.replace(/\D/g, "");
  if (phone) {
    window.open(
      `https://wa.me/${phone.length <= 11 ? "55" + phone : phone}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener",
    );
    return;
  }
  void navigator.clipboard.writeText(text).then(
    () =>
      toast.success("Convite copiado.", { description: "Cole no WhatsApp ou e-mail do membro." }),
    () => toast.info(text),
  );
}
export function Members() {
  const { data, act } = useJunta();
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("active"),
    [editing, setEditing] = useState<Member | null>(null),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const members = data.members.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "all" || (filter === "active" ? m.active : !m.active)),
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")),
      email: String(f.get("email")).toLowerCase().trim() || null,
      phone: String(f.get("phone")),
      active: f.get("active") === "on",
      monthly_limit: Number(f.get("limit")) || null,
      function_ids: f.getAll("function").map(String),
      linked_member_id: String(f.get("linked")) || null,
      link_rule: (String(f.get("rule")) || null) as "together" | "apart" | null,
    };
    setBusy(true);
    const ok = await act(
      () => saveMember({ data: { ...values, ...(editing ? { id: editing.id } : {}) } }),
      "Membro salvo.",
      (d) => ({
        ...d,
        members: editing
          ? d.members.map((m) => (m.id === editing.id ? { ...m, ...values } : m))
          : [
              ...d.members,
              {
                ...values,
                id: crypto.randomUUID(),
                user_id: null,
                photo_url: null,
                created_at: new Date().toISOString(),
              },
            ],
      }),
    );
    setBusy(false);
    if (ok) setOpen(false);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Membros</h1>
          <p className="heading-subtitle">Quem faz parte da Junta e em que pode servir</p>
        </div>
        {data.admin && (
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus />
            Novo membro
          </Button>
        )}
      </div>
      <div className="filter-bar">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-3.5 text-muted-foreground" size={17} />
          <input
            className="search-input pl-10"
            aria-label="Buscar membro"
            placeholder="Buscar membro"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="segmented">
          {[
            ["active", "Ativos"],
            ["inactive", "Inativos"],
            ["all", "Todos"],
          ].map(([id, label]) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              className={filter === id ? "selected" : ""}
              onClick={() => setFilter(id ?? "all")}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <p className="help-text mb-5">
        <Users size={14} className="inline mr-1" />
        {members.length} membros · {data.functions.length} funções
      </p>
      <div className="member-grid">
        {members.map((m, i) => (
          <article className="member-card" key={m.id}>
            <div className="member-card-top">
              <Avatar name={m.name} variant={i} photo={m.photo_url} />
              <div>
                <h3>{m.name}</h3>
                <Tag tone={m.active ? "" : "neutral"}>{m.active ? "Ativo" : "Inativo"}</Tag>
              </div>
            </div>
            <div className="meta-line">
              <Mail />
              {m.email ?? "Sem e-mail (não acessa o app)"}
            </div>
            {m.phone && <div className="meta-line">WhatsApp: {m.phone}</div>}
            <div className="tags">
              {data.functions
                .filter((f) => m.function_ids.includes(f.id))
                .map((f) => (
                  <Tag tone="neutral" key={f.id}>
                    {f.name}
                  </Tag>
                ))}
            </div>
            <div className="member-card-foot">
              <span>
                {m.monthly_limit ? `Até ${m.monthly_limit} escalas / mês` : "Sem limite mensal"}
              </span>
              {data.admin && (
                <Button
                  variant="ghost"
                  size="icon"
                  title="Editar membro"
                  onClick={() => {
                    setEditing(m);
                    setOpen(true);
                  }}
                >
                  <Pencil />
                </Button>
              )}
            </div>
            {data.admin && !m.user_id && m.email && (
              <Button variant="outline" className="w-full mt-3" onClick={() => invite(m)}>
                <Mail />
                Enviar convite
              </Button>
            )}
          </article>
        ))}
      </div>
      {!members.length && (
        <Empty title="Nenhum membro encontrado">Cadastre os membros para montar as escalas</Empty>
      )}
      <Modal
        title={editing ? "Editar membro" : "Novo membro"}
        open={open}
        onClose={() => setOpen(false)}
      >
        <form onSubmit={submit}>
          <Field label="Nome completo">
            <input name="name" required minLength={2} defaultValue={editing?.name} />
          </Field>
          <Field label="E-mail (opcional)">
            <input name="email" type="email" defaultValue={editing?.email ?? ""} />
            <span className="help-text font-normal">
              Só é preciso para a pessoa entrar no app com a conta Google. Sem e-mail ela continua
              nas escalas.
            </span>
          </Field>
          <Field label="Telefone / WhatsApp">
            <input name="phone" type="tel" defaultValue={editing?.phone} />
          </Field>
          <Field label="Limite de escalas por mês (opcional)">
            <input name="limit" type="number" min="1" defaultValue={editing?.monthly_limit ?? ""} />
          </Field>
          <div className="field">Funções que pode exercer</div>
          {data.functions.map((f) => (
            <label className="form-check" key={f.id}>
              <input
                type="checkbox"
                name="function"
                value={f.id}
                defaultChecked={editing?.function_ids.includes(f.id) ?? false}
              />
              {f.name}
            </label>
          ))}
          <div className="form-grid mt-4">
            <Field label="Membro vinculado">
              <select name="linked" defaultValue={editing?.linked_member_id ?? ""}>
                <option value="">Nenhum</option>
                {data.members
                  .filter((m) => m.id !== editing?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Regra de vínculo">
              <select name="rule" defaultValue={editing?.link_rule ?? ""}>
                <option value="">Sem regra</option>
                <option value="together">Servir juntos</option>
                <option value="apart">Nunca no mesmo dia</option>
              </select>
            </Field>
          </div>
          <label className="form-check">
            <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} />
            Membro ativo
          </label>
          <Submit busy={busy} onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </>
  );
}
