import { useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  CheckCircle2,
  Clock,
  Send,
  MailX,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useJunta } from "./junta-context";
import { Avatar, Empty, Modal, Field, Submit, PhoneInput, LevelTag } from "./junta-common";
import { deleteMember, saveMember, saveService, saveFunction } from "@/lib/junta.functions";
import { toast } from "sonner";
import { askConfirm } from "@/lib/confirm";
import { showFormHint } from "@/lib/form-hint";
import {
  levelLabel,
  localDate,
  type JuntaData,
  type Member,
  type MemberLevel,
  type Service,
} from "@/lib/junta-types";
import { whatsappNumber } from "@/lib/phone";
import { Select } from "./select";
/** The demo's version of deleteMember: takes the person out of everything on the screen. */
function withoutMember(d: JuntaData, m: Member): JuntaData {
  return {
    ...d,
    admin_emails: d.admin_emails.filter((x) => x !== m.email),
    members: d.members
      .filter((x) => x.id !== m.id)
      .map((x) =>
        x.linked_member_id === m.id ? { ...x, linked_member_id: null, link_rule: null } : x,
      ),
    services: d.services.map((s) =>
      s.fixed_member_id === m.id ? { ...s, fixed_member_id: null } : s,
    ),
    assignments: d.assignments.map((a) =>
      a.member_id === m.id ? { ...a, member_id: null, warning: null, duties: [] } : a,
    ),
    maintenance: d.maintenance.map((t) =>
      t.responsible_id === m.id ? { ...t, responsible_id: null } : t,
    ),
    visits: d.visits.map((v) => ({
      ...v,
      member_ids: v.member_ids.filter((id) => id !== m.id),
      devotional_id: v.devotional_id === m.id ? null : v.devotional_id,
    })),
    meetings: d.meetings.map((e) => ({
      ...e,
      member_ids: e.member_ids.filter((id) => id !== m.id),
    })),
  };
}
function invite(m: Member) {
  const text = `Olá, ${m.name.split(" ")[0]}! Você foi cadastrado(a) no Diakon6, o app da Junta Diaconal. Para acessar, entre com a conta Google do e-mail ${m.email} em ${window.location.origin}/entrar`;
  const phone = whatsappNumber(m.phone);
  if (phone) {
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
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
  const month = localDate().slice(0, 7);
  const monthName = new Date().toLocaleDateString("pt-BR", { month: "long" });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")),
      email: String(f.get("email")).toLowerCase().trim() || null,
      phone: String(f.get("phone")),
      active: f.get("active") === "on",
      level: (f.get("level") === "trainee" ? "trainee" : "oficial") as MemberLevel,
      monthly_limit: Number(f.get("limit")) || null,
      function_ids: f.getAll("function").map(String),
      linked_member_id: String(f.get("linked")) || null,
      link_rule: (String(f.get("rule")) || null) as "together" | "apart" | null,
    };
    const admin = f.get("admin") === "on";
    if (admin && !values.email) {
      showFormHint(
        e.currentTarget.querySelector('input[name="email"]'),
        "Para ser administrador, a pessoa precisa do e-mail com que entra no Google.",
      );
      return;
    }
    setBusy(true);
    const ok = await act(
      () =>
        saveMember({
          data: {
            ...values,
            ...(editing ? { id: editing.id } : {}),
            admin,
          },
        }),
      "Membro salvo.",
      (d) => ({
        ...d,
        admin_emails: [
          ...d.admin_emails.filter((x) => x !== editing?.email && x !== values.email),
          ...(admin && values.email ? [values.email] : []),
        ],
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
  async function remove(m: Member) {
    const upcoming = data.assignments.filter(
      (a) => a.member_id === m.id && a.date >= localDate(),
    ).length;
    const places =
      upcoming === 0
        ? "Sai de todas as escalas, inclusive das passadas"
        : `Sai de todas as escalas, inclusive das passadas, e ${upcoming === 1 ? "1 próxima fica com vaga" : `${upcoming} próximas ficam com vaga`} em aberto`;
    if (
      !(await askConfirm(
        `Excluir ${m.name.trim()}? ${places}. Perde também o acesso ao app desta igreja. Não dá para desfazer: para guardar o histórico, edite e desmarque “Membro ativo”.`,
      ))
    )
      return;
    await act(
      () => deleteMember({ data: { id: m.id } }),
      "Membro excluído.",
      (d) => withoutMember(d, m),
    );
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
      <p className="help-text mb-4">
        {members.length} {members.length === 1 ? "membro" : "membros"}
      </p>
      {members.length > 0 && (
        <div className="mem-list" role="table" aria-label="Membros">
          <div className="mem-row mem-head" role="row">
            <span role="columnheader">Nome</span>
            <span role="columnheader">Funções</span>
            <span role="columnheader">WhatsApp</span>
            <span role="columnheader">Escalas em {monthName}</span>
            <span role="columnheader">Acesso</span>
            <span role="columnheader" aria-label="Ações" />
          </div>
          {members.map((m, i) => {
            const functions = data.functions.filter((f) => m.function_ids.includes(f.id));
            const served = data.assignments.filter(
              (a) => a.member_id === m.id && a.date.startsWith(month),
            ).length;
            return (
              <div className={`mem-row ${m.active ? "" : "inactive"}`} role="row" key={m.id}>
                <span className="mem-who" role="cell">
                  <Avatar name={m.name} variant={i} photo={m.photo_url} />
                  <span className="min-w-0">
                    <strong>
                      {m.name}
                      <LevelTag level={m.level} />
                      {m.email && data.admin_emails.includes(m.email) && (
                        <span className="mem-admin">Admin</span>
                      )}
                      {!m.active && <span className="mem-inactive">Inativo</span>}
                    </strong>
                    <small className="mem-email">{m.email ?? "Sem e-mail"}</small>
                  </span>
                </span>
                <span role="cell" data-label="Funções">
                  {functions.length ? functions.map((f) => f.name).join(", ") : "—"}
                </span>
                <span role="cell" data-label="WhatsApp" className="tabular-nums">
                  {m.phone || "—"}
                </span>
                <span role="cell" data-label="Escalas" className="tabular-nums">
                  {served}
                  {m.monthly_limit ? (
                    <small className="mem-limit">máx. {m.monthly_limit}</small>
                  ) : null}
                </span>
                <span role="cell" data-label="Acesso" className="mem-access">
                  {m.user_id ? (
                    <>
                      <CheckCircle2 size={14} className="mem-ok" />
                      Já entrou
                    </>
                  ) : m.email ? (
                    data.admin ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mem-invite"
                        onClick={() => invite(m)}
                      >
                        <Send />
                        Convidar
                      </Button>
                    ) : (
                      <>
                        <Clock size={14} />
                        Ainda não entrou
                      </>
                    )
                  ) : (
                    <>
                      <MailX size={14} />
                      Sem e-mail
                    </>
                  )}
                </span>
                <span role="cell" className="mem-actions">
                  {data.admin && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" title="Mais opções">
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditing(m);
                            setOpen(true);
                          }}
                        >
                          <Pencil />
                          Editar
                        </DropdownMenuItem>
                        {/* Nobody deletes themselves: the church would lose its admin. */}
                        {m.user_id !== data.userId && m.email !== data.profile.email && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => void remove(m)}
                            >
                              <Trash2 />
                              Excluir
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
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
          <div className="field">
            Nível
            <div className="level-choice" role="radiogroup" aria-label="Nível">
              {(["oficial", "trainee"] as const).map((l) => (
                <label key={l}>
                  <input
                    type="radio"
                    name="level"
                    value={l}
                    defaultChecked={(editing?.level ?? "oficial") === l}
                  />
                  <span>{levelLabel[l]}</span>
                </label>
              ))}
            </div>
          </div>
          <Field label="E-mail (opcional)">
            <input name="email" type="email" defaultValue={editing?.email ?? ""} />
            <span className="help-text font-normal">
              Só é preciso para a pessoa entrar no app com a conta Google. Sem e-mail ela continua
              nas escalas.
            </span>
          </Field>
          <Field label="Telefone / WhatsApp">
            <PhoneInput name="phone" defaultValue={editing?.phone} />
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
              <Select name="linked" defaultValue={editing?.linked_member_id ?? ""}>
                <option value="">Nenhum</option>
                {data.members
                  .filter((m) => m.id !== editing?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Regra de vínculo">
              <Select name="rule" defaultValue={editing?.link_rule ?? ""}>
                <option value="">Sem regra</option>
                <option value="together">Servir juntos</option>
                <option value="apart">Nunca no mesmo dia</option>
              </Select>
            </Field>
          </div>
          <label className="form-check">
            <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} />
            Membro ativo
          </label>
          <label className="form-check mem-admin-check">
            <input
              type="checkbox"
              name="admin"
              defaultChecked={Boolean(editing?.email && data.admin_emails.includes(editing.email))}
            />
            <span>
              Administrador desta igreja
              <small>Pode editar escalas, membros e tudo o resto. Precisa do e-mail.</small>
            </span>
          </label>
          <Submit busy={busy} onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </>
  );
}
