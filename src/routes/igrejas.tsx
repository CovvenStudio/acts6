import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ChevronRight, Church, LogOut, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Busy, LogoSpinner } from "@/components/loader";
import { Brand, Field } from "@/components/junta-common";
import { AuthStory } from "@/components/auth-story";
import {
  createChurch,
  enterChurch,
  getSession,
  listChurches,
  signOut,
  updateChurch,
} from "@/lib/junta.functions";
import type { ChurchChoice } from "@/lib/junta-types";
import { pageHead } from "@/lib/metadata";

// After sign-in: choose which church to open, or register one. Each church's data is separate.
export const Route = createFileRoute("/igrejas")({
  beforeLoad: async () => {
    if (!(await getSession())) throw redirect({ to: "/entrar" });
  },
  loader: () => listChurches(),
  head: () => pageHead("Sua igreja", "Escolha a igreja ou cadastre uma nova."),
  component: Churches,
});

/** null: the list; "new": register a church; a church: complete or change its details. */
type Editing = null | "new" | ChurchChoice;

function Churches() {
  const { name, churches } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Editing>(churches.length ? null : "new");
  const [opening, setOpening] = useState<string | null>(null);
  const first = name.split(" ")[0] || "";

  /** Opens the church: data of the church used before is dropped from the cache. */
  async function open(id: string) {
    setOpening(id);
    try {
      await enterChurch({ data: { id } });
      queryClient.clear();
      await navigate({ to: "/inicio" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir a igreja.");
      setOpening(null);
    }
  }

  function choose(church: ChurchChoice) {
    // The church made for older data still needs a name and address from its admin.
    if (church.needs_setup && church.admin) setEditing(church);
    else void open(church.id);
  }

  async function leave() {
    await signOut();
    queryClient.clear();
    await navigate({ to: "/entrar" });
  }

  return (
    <div className="auth-layout">
      <AuthStory />
      <div className="auth-box church-gate">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        {editing ? (
          <ChurchForm
            church={editing === "new" ? null : editing}
            firstTime={!churches.length}
            onCancel={churches.length ? () => setEditing(null) : undefined}
            onSaved={async (id) => {
              if (editing === "new") {
                // createChurch already opened it in this session.
                queryClient.clear();
                await navigate({ to: "/inicio" });
              } else if (editing.needs_setup) await open(id);
              else {
                await router.invalidate();
                setEditing(null);
              }
            }}
          />
        ) : (
          <div className="auth-form">
            <div className="page-eyebrow">{first ? `Olá, ${first}` : "Bem-vindo"}</div>
            <h1>Escolha a igreja</h1>
            <p>
              {churches.length > 1
                ? "Você faz parte de mais de uma igreja. Cada uma tem as suas escalas, membros e dados, sempre separados."
                : "Entre na sua igreja, ou cadastre outra se também serve noutra comunidade."}
            </p>
            <ul className="church-list">
              {churches.map((church) => (
                <li key={church.id}>
                  <button
                    type="button"
                    className="church-choice"
                    onClick={() => choose(church)}
                    disabled={Boolean(opening)}
                    aria-busy={opening === church.id}
                  >
                    <span className="church-mark" aria-hidden="true">
                      <Church size={18} />
                    </span>
                    <span className="church-text">
                      <strong>{church.name}</strong>
                      <small>
                        {church.needs_setup && church.admin
                          ? "Complete o nome e a morada"
                          : church.address || "Sem morada"}
                      </small>
                    </span>
                    <span className={`church-role ${church.admin ? "admin" : ""}`}>
                      {church.admin ? "Administrador" : "Membro"}
                    </span>
                    {opening === church.id ? (
                      <LogoSpinner size={16} />
                    ) : (
                      <ChevronRight size={16} className="church-go" aria-hidden="true" />
                    )}
                  </button>
                  {church.admin && !church.needs_setup && (
                    <button
                      type="button"
                      className="church-edit"
                      onClick={() => setEditing(church)}
                      aria-label={`Editar ${church.name}`}
                      title="Editar nome e morada"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              size="lg"
              className="w-full h-12 church-new"
              onClick={() => setEditing("new")}
            >
              <Plus />
              Cadastrar uma igreja
            </Button>
          </div>
        )}
        <div className="church-gate-foot">
          <button type="button" onClick={() => void leave()}>
            <LogOut size={14} />
            Sair
          </button>
          {!editing && (
            <button type="button" onClick={() => void router.invalidate()}>
              Atualizar lista
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ChurchForm({
  church,
  firstTime,
  onCancel,
  onSaved,
}: {
  church: ChurchChoice | null;
  firstTime: boolean;
  onCancel?: (() => void) | undefined;
  onSaved: (id: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const setup = church?.needs_setup;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name") ?? "").trim(),
      address: String(f.get("address") ?? "").trim(),
    };
    setBusy(true);
    try {
      let id = church?.id ?? "";
      if (church) await updateChurch({ data: { id, ...values } });
      else id = await createChurch({ data: values });
      await onSaved(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar a igreja.");
      setBusy(false);
    }
  }

  return (
    <form className="auth-form church-form" onSubmit={submit}>
      <div className="page-eyebrow">
        {firstTime ? "Primeiro passo" : church ? "Dados da igreja" : "Nova igreja"}
      </div>
      <h1>
        {setup
          ? "Complete a sua igreja"
          : church
            ? "Editar igreja"
            : firstTime
              ? "Cadastre a sua igreja"
              : "Cadastrar igreja"}
      </h1>
      <p>
        {setup
          ? "Os dados que já usa ficam todos aqui. Falta só o nome e a morada da igreja."
          : church
            ? "O nome e a morada aparecem para todos os membros desta igreja."
            : "Você será o administrador. Depois, cadastre os membros em Membros: quem tiver e-mail entra com a própria conta Google e vê só esta igreja."}
      </p>
      <Field label="Nome da igreja">
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          autoComplete="organization"
          defaultValue={setup ? "" : church?.name}
          placeholder="Ex.: Igreja Presbiteriana de Lisboa"
          autoFocus
        />
      </Field>
      <Field label="Morada / Endereço">
        <span className="church-address">
          <MapPin size={15} aria-hidden="true" />
          <input
            name="address"
            required
            minLength={5}
            maxLength={300}
            autoComplete="street-address"
            defaultValue={church?.address}
            placeholder="Rua, número, código postal e cidade"
          />
        </span>
      </Field>
      <div className="church-form-actions">
        {onCancel && (
          <Button type="button" variant="ghost" size="lg" onClick={onCancel} disabled={busy}>
            Voltar
          </Button>
        )}
        <Button type="submit" size="lg" className="h-12 church-submit" disabled={busy}>
          {busy ? (
            <Busy>Salvando…</Busy>
          ) : church ? (
            setup ? (
              "Salvar e entrar"
            ) : (
              "Salvar"
            )
          ) : (
            "Cadastrar e entrar"
          )}
        </Button>
      </div>
    </form>
  );
}
