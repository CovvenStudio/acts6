import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock, MapPin, Search, ShieldCheck, Users } from "lucide-react";
import { Busy } from "./loader";
import { Avatar } from "./junta-common";
import { listSystemChurches, listSystemUsers } from "@/lib/junta.functions";
import type { SystemUser } from "@/lib/junta-types";

const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })
    : "—";
const dayTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Nunca";
/** "Dez 2026". */
function monthYear(iso: string) {
  const d = new Date(iso);
  const month = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${d.getFullYear()}`;
}
/** Up to two initials of the church's own words ("Igreja Presbiteriana Central" → "PC"). */
function initials(name: string) {
  const skip = /^(igreja|da|de|do|das|dos|e|a|o)$/i;
  const words = name.split(/\s+/).filter(Boolean);
  const own = words.filter((w) => !skip.test(w));
  return (own.length ? own : words)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}
/** A stable color for each church. */
const toneOf = (id: string) => [...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 5;
/** Accent- and case-insensitive search. */
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="page-heading">
      <div>
        <h1 className="welcome-heading">{title}</h1>
        <p className="heading-subtitle">{subtitle}</p>
      </div>
    </div>
  );
}

function Filter({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="system-search">
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}

/** System area: every registered church. */
export function SystemChurches() {
  const churches = useQuery({ queryKey: ["system-churches"], queryFn: () => listSystemChurches() });
  const [q, setQ] = useState("");
  const list = (churches.data ?? []).filter((c) =>
    norm(
      `${c.name} ${c.address} ${c.admins.map((a) => `${a.name} ${a.email}`).join(" ")}`,
    ).includes(norm(q)),
  );
  return (
    <>
      <Heading title="Igrejas" subtitle="Todas as igrejas cadastradas no Diakon6" />
      {churches.isPending ? (
        <p className="approvals-loading">
          <Busy>Carregando igrejas…</Busy>
        </p>
      ) : (
        <>
          <div className="system-toolbar">
            <Filter
              value={q}
              onChange={setQ}
              placeholder="Procurar igreja, morada ou administrador"
            />
            <span className="system-total">
              {churches.data?.length === 1 ? "1 igreja" : `${churches.data?.length ?? 0} igrejas`}
            </span>
          </div>
          {!list.length ? (
            <div className="approvals-empty">Nenhuma igreja encontrada.</div>
          ) : (
            <ul className="church-cards">
              {list.map((c) => (
                <li key={c.id} className="church-card">
                  <div className="church-card-head">
                    <span className={`church-monogram tone-${toneOf(c.id)}`} aria-hidden="true">
                      {initials(c.name)}
                    </span>
                    <div className="church-card-title">
                      <strong>{c.name}</strong>
                      <small>
                        <MapPin size={13} aria-hidden="true" />
                        {c.address || "Sem morada"}
                      </small>
                    </div>
                    <span className={`church-state ${c.needs_setup ? "setup" : "ok"}`}>
                      {c.needs_setup ? "Por completar" : "Ativa"}
                    </span>
                  </div>
                  <div className="church-stats">
                    <div>
                      <span className="church-stat-icon members" aria-hidden="true">
                        <Users size={15} />
                      </span>
                      <strong>{c.active_members}</strong>
                      <small>
                        {c.active_members === 1 ? "membro ativo" : "membros ativos"}
                        {c.members > c.active_members &&
                          ` · ${c.members - c.active_members} inativos`}
                      </small>
                    </div>
                    <div>
                      <span className="church-stat-icon admins" aria-hidden="true">
                        <ShieldCheck size={15} />
                      </span>
                      <strong>{c.admins.length}</strong>
                      <small>{c.admins.length === 1 ? "administrador" : "administradores"}</small>
                    </div>
                    <div>
                      <span className="church-stat-icon since" aria-hidden="true">
                        <CalendarDays size={15} />
                      </span>
                      <strong className="church-stat-date">{monthYear(c.created_at)}</strong>
                      <small>cadastrada</small>
                    </div>
                  </div>
                  <div className="church-admins">
                    <span className="church-admins-label">Administradores</span>
                    {c.admins.length ? (
                      <ul>
                        {c.admins.map((a) => (
                          <li key={a.email}>
                            <Avatar name={a.name || a.email} photo={a.photo_url} />
                            <span>
                              <strong>{a.name || "Ainda não entrou"}</strong>
                              <small>{a.email}</small>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>Sem administrador.</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

const accessLabel: Record<SystemUser["access"], string> = {
  owner: "Responsável pelo sistema",
  approved: "Pode cadastrar igrejas",
  member: "Com igreja",
  pending: "Aguarda aprovação",
  refused: "Acesso recusado",
  none: "Sem igreja",
};

/** System area: everyone who signed in. */
export function SystemUsers() {
  const users = useQuery({ queryKey: ["system-users"], queryFn: () => listSystemUsers() });
  const [q, setQ] = useState("");
  const list = (users.data ?? []).filter((u) =>
    norm(`${u.name} ${u.email} ${u.churches.map((c) => c.name).join(" ")}`).includes(norm(q)),
  );
  return (
    <>
      <Heading title="Usuários" subtitle="Todas as pessoas que já entraram no Diakon6" />
      {users.isPending ? (
        <p className="approvals-loading">
          <Busy>Carregando usuários…</Busy>
        </p>
      ) : (
        <>
          <div className="system-toolbar">
            <Filter value={q} onChange={setQ} placeholder="Procurar nome, e-mail ou igreja" />
            <span className="system-total">
              {users.data?.length === 1 ? "1 usuário" : `${users.data?.length ?? 0} usuários`}
            </span>
          </div>
          {!list.length ? (
            <div className="approvals-empty">Nenhum usuário encontrado.</div>
          ) : (
            <ul className="system-cards">
              {list.map((u) => (
                <li key={u.id} className="system-card system-user-card">
                  <div className="system-card-head">
                    <Avatar name={u.name} photo={u.photo_url} />
                    <div className="system-card-title">
                      <strong>{u.name}</strong>
                      <small>{u.email}</small>
                    </div>
                    <span className={`system-access ${u.access}`}>
                      {u.access === "owner" ? <ShieldCheck size={12} /> : null}
                      {u.access === "pending" ? <Clock size={12} /> : null}
                      {accessLabel[u.access]}
                    </span>
                  </div>
                  <dl className="system-facts">
                    <div className="system-admins">
                      <dt>Igrejas</dt>
                      <dd>
                        {u.churches.length
                          ? u.churches.map((c) => (
                              <span key={c.id}>
                                <Users size={12} aria-hidden="true" /> {c.name}{" "}
                                <small>{c.admin ? "Administrador" : "Membro"}</small>
                              </span>
                            ))
                          : "Nenhuma"}
                      </dd>
                    </div>
                    <div>
                      <dt>Cadastro</dt>
                      <dd>{day(u.created_at)}</dd>
                    </div>
                    <div>
                      <dt>Último acesso</dt>
                      <dd>{dayTime(u.last_seen)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
