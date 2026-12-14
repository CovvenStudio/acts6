import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  HeartHandshake,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Search,
  ShoppingBasket,
  Trash2,
  Users,
  X,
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
import { Empty, Field, Modal, PhoneInput, Submit } from "./junta-common";
import { dateLabel, localDate, visitStatusLabel, type Family } from "@/lib/junta-types";
import { deleteFamily, saveFamily } from "@/lib/junta.functions";
import { askConfirm } from "@/lib/confirm";

const shortDate = (d: string) =>
  dateLabel(d, { day: "numeric", month: "short", year: "numeric" }).replaceAll(".", "");
const monthName = (month: string) => dateLabel(`${month}-01`, { month: "long", year: "numeric" });

/** Famílias: one list for Visitação and Assistências. */
export function Families() {
  const { data } = useJunta();
  const [form, setForm] = useState<Family | "new" | null>(null);
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const families = data.families.filter(
    (f) =>
      !q ||
      f.name.toLowerCase().includes(q) ||
      f.members.some((m) => m.toLowerCase().includes(q)) ||
      f.address.toLowerCase().includes(q),
  );
  const people = data.families.reduce((n, f) => n + f.members.length, 0);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Famílias</h1>
          <p className="heading-subtitle">
            As famílias que a Junta visita e assiste, com quem mora em cada casa
          </p>
        </div>
        {data.admin && (
          <Button onClick={() => setForm("new")}>
            <Plus />
            Nova família
          </Button>
        )}
      </div>

      {data.families.length ? (
        <>
          <div className="fam-toolbar">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-3.5 text-muted-foreground" size={17} />
              <input
                className="search-input pl-10"
                aria-label="Buscar família"
                placeholder="Buscar família, pessoa ou morada"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <p className="help-text">
              {data.families.length} {data.families.length === 1 ? "família" : "famílias"} ·{" "}
              {people} {people === 1 ? "pessoa" : "pessoas"}
            </p>
          </div>
          {families.length ? (
            <div className="fam-grid">
              {families.map((f) => (
                <FamilyCard key={f.id} family={f} onEdit={() => setForm(f)} />
              ))}
            </div>
          ) : (
            <p className="people-none">Nenhuma família encontrada.</p>
          )}
        </>
      ) : (
        <Empty title="Nenhuma família cadastrada">
          {data.admin
            ? "Use “Nova família” para cadastrar o nome, quem mora na casa, a morada e o telefone. A mesma família serve para Visitação e Assistências."
            : "O administrador ainda não cadastrou famílias."}
        </Empty>
      )}

      {form && <FamilyForm family={form === "new" ? null : form} onClose={() => setForm(null)} />}
    </>
  );
}

function FamilyCard({ family: f, onEdit }: { family: Family; onEdit: () => void }) {
  const { data, act } = useJunta();
  const prefix = data.demo ? "/demo" : "";
  const visits = data.visits.filter((v) => v.family_id === f.id);
  const open = visits.find((v) => v.status !== "done");
  const last = visits
    .filter((v) => v.status === "done" && v.date)
    .map((v) => v.date!)
    .sort()
    .at(-1);
  const baskets = data.baskets.filter((b) => b.family_id === f.id);
  const month = localDate().slice(0, 7);
  const thisMonth = baskets.filter((b) => b.month === month);
  const lastDelivered = baskets
    .filter((b) => b.delivered_at)
    .map((b) => b.delivered_at!.slice(0, 10))
    .sort()
    .at(-1);

  return (
    <article className="fam-card">
      <header className="fam-head">
        <span className="fam-icon" aria-hidden="true">
          {f.name
            .replace(/^(família|dona|sr\.?|sra\.?)\s+/i, "")
            .trim()
            .charAt(0)
            .toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h3>{f.name}</h3>
          <p className="fam-meta">
            <Users size={13} />
            {f.members.length
              ? `${f.members.length} ${f.members.length === 1 ? "pessoa" : "pessoas"}`
              : "Ninguém indicado"}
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
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil />
                Editar família
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() =>
                  void askConfirm(
                    `Excluir a ${f.name}?${
                      visits.length || baskets.length
                        ? ` ${[
                            visits.length &&
                              `${visits.length} ${visits.length === 1 ? "visita" : "visitas"}`,
                            baskets.length &&
                              `${baskets.length} ${baskets.length === 1 ? "cabaz" : "cabazes"}`,
                          ]
                            .filter(Boolean)
                            .join(" e ")} também serão excluídos.`
                        : ""
                    }`,
                  ).then(
                    (ok) =>
                      ok &&
                      void act(
                        () => deleteFamily({ data: { id: f.id } }),
                        "Família excluída.",
                        (d) => ({
                          ...d,
                          families: d.families.filter((x) => x.id !== f.id),
                          visits: d.visits.filter((x) => x.family_id !== f.id),
                          baskets: d.baskets.filter((x) => x.family_id !== f.id),
                        }),
                      ),
                  )
                }
              >
                <Trash2 />
                Excluir família
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      {f.members.length > 0 && (
        <ul className="fam-members">
          {f.members.map((m, i) => (
            <li key={`${m}-${i}`}>{m}</li>
          ))}
        </ul>
      )}

      <div className="fam-contact">
        {f.address ? (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.address)}`}
            target="_blank"
            rel="noreferrer"
          >
            <MapPin size={14} />
            {f.address}
          </a>
        ) : (
          <span className="text-muted-foreground">
            <MapPin size={14} />
            Sem morada
          </span>
        )}
        {f.phone ? (
          <a href={`tel:${f.phone.replace(/\s/g, "")}`}>
            <Phone size={14} />
            {f.phone}
          </a>
        ) : (
          <span className="text-muted-foreground">
            <Phone size={14} />
            Sem telefone
          </span>
        )}
      </div>
      {f.notes && <p className="fam-notes">{f.notes}</p>}

      <footer className="fam-foot">
        <Link
          to={`${prefix}/visitacao`}
          search={open || !data.admin ? {} : { familia: f.id }}
          className="fam-stat"
        >
          <HeartHandshake size={15} />
          <span>
            <small>Visitação</small>
            {open ? (
              <strong className={`visit-status ${open.status}`}>
                {visitStatusLabel[open.status]}
              </strong>
            ) : (
              <strong>{last ? `Última em ${shortDate(last)}` : "Nunca visitada"}</strong>
            )}
          </span>
        </Link>
        <Link
          to={`${prefix}/assistencias`}
          search={thisMonth.length || !data.admin ? {} : { familia: f.id }}
          className="fam-stat"
        >
          <ShoppingBasket size={15} />
          <span>
            <small>Cabazes</small>
            <strong>
              {thisMonth.length
                ? `${thisMonth.length} em ${monthName(month).split(" ")[0]}`
                : lastDelivered
                  ? `Último em ${shortDate(lastDelivered)}`
                  : "Nenhum ainda"}
            </strong>
          </span>
        </Link>
      </footer>
    </article>
  );
}

export function FamilyForm({ family, onClose }: { family: Family | null; onClose: () => void }) {
  const { act } = useJunta();
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<string[]>(family?.members.length ? family.members : [""]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      members: members.map((m) => m.trim()).filter(Boolean),
      address: String(f.get("address")).trim(),
      phone: String(f.get("phone")),
      notes: String(f.get("notes")).trim(),
    };
    setBusy(true);
    const ok = await act(
      () => saveFamily({ data: { ...values, ...(family ? { id: family.id } : {}) } }),
      "Família salva.",
      (d) => ({
        ...d,
        families: family
          ? d.families.map((x) => (x.id === family.id ? { ...x, ...values } : x))
          : [
              ...d.families,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ].sort((a, b) => a.name.localeCompare(b.name)),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={family ? "Editar família" : "Nova família"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nome da família">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={family?.name}
            placeholder="Ex.: Família Carvalho"
          />
        </Field>
        <div className="field">
          <span>Membros da família</span>
          <div className="fam-member-inputs">
            {members.map((m, i) => (
              <div key={i} className="fam-member-input">
                <input
                  value={m}
                  aria-label={`Membro ${i + 1}`}
                  placeholder={i === 0 ? "Ex.: Maria Carvalho (mãe)" : "Nome"}
                  maxLength={80}
                  onChange={(e) =>
                    setMembers((list) => list.map((x, j) => (j === i ? e.target.value : x)))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setMembers((list) => [...list, ""]);
                    }
                  }}
                />
                {members.length > 1 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Tirar"
                    onClick={() => setMembers((list) => list.filter((_, j) => j !== i))}
                  >
                    <X />
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => setMembers((list) => [...list, ""])}
            >
              <Plus />
              Adicionar pessoa
            </Button>
          </div>
        </div>
        <Field label="Morada">
          <input
            name="address"
            defaultValue={family?.address}
            placeholder="Rua, número, andar, localidade"
          />
        </Field>
        <Field label="Telefone">
          <PhoneInput name="phone" defaultValue={family?.phone} />
        </Field>
        <Field label="Observações (opcional)">
          <textarea name="notes" maxLength={500} rows={2} defaultValue={family?.notes} />
        </Field>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}
