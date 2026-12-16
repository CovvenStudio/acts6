import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  ChevronRight,
  Church,
  Clock,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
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
  requestAccess,
  signOut,
  updateChurch,
} from "@/lib/junta.functions";
import type { AccessRequest, ChurchChoice } from "@/lib/junta-types";
import { pageHead } from "@/lib/metadata";

// After sign-in: choose which church to open. Someone with no church asks for access first;
// once a system owner (ADMIN_EMAILS) approves, they register their church. Each church's data is separate.
export const Route = createFileRoute("/igrejas")({
  beforeLoad: async () => {
    if (!(await getSession())) throw redirect({ to: "/entrar" });
  },
  loader: () => listChurches(),
  head: () => pageHead("Sua igreja", "Escolha a sua igreja."),
  component: Churches,
});

/** null: the list; "new": register a church; a church: complete or change its details. */
type Editing = null | "new" | ChurchChoice;

function Churches() {
  const { name, email, churches, owner, can_create: canCreate, request } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const waiting = request?.status === "pending";
  const [editing, setEditing] = useState<Editing>(churches.length || !canCreate ? null : "new");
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
        ) : !churches.length && request ? (
          <Access request={request} email={email} />
        ) : (
          <div className="auth-form">
            <div className="page-eyebrow">{first ? `Olá, ${first}` : "Bem-vindo"}</div>
            <h1>Escolha a igreja</h1>
            <p>
              {churches.length > 1
                ? "Você faz parte de mais de uma igreja. Cada uma tem as suas escalas, membros e dados, sempre separados."
                : "Entre na sua igreja para continuar."}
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
            {canCreate ? (
              <Button
                variant="outline"
                size="lg"
                className="w-full h-12 church-new"
                onClick={() => setEditing("new")}
              >
                <Plus />
                Cadastrar uma igreja
              </Button>
            ) : waiting ? (
              <div className="church-request-note">
                <Clock size={15} aria-hidden="true" />
                <span>O seu pedido para cadastrar igrejas aguarda aprovação.</span>
              </div>
            ) : (
              <AskAgain label="Pedir acesso para cadastrar uma igreja" />
            )}
          </div>
        )}
        <div className="church-gate-foot">
          <button type="button" onClick={() => void leave()}>
            <LogOut size={14} />
            Sair
          </button>
          {owner && !editing && (
            <Link to="/admin/aprovacoes" className="church-gate-admin">
              <ShieldCheck size={14} />
              Administração do sistema
            </Link>
          )}
          {!editing && (
            <button type="button" onClick={() => void router.invalidate()}>
              <RefreshCw size={13} />
              Atualizar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Someone with no church: their access request, waiting or refused. */
function Access({ request, email }: { request: AccessRequest; email: string }) {
  const refused = request.status === "refused";
  return (
    <div className="auth-form">
      <div className="page-eyebrow">{refused ? "Pedido de acesso" : "Pedido enviado"}</div>
      <h1>{refused ? "Acesso não aprovado" : "Aguardando aprovação"}</h1>
      <p>
        {refused
          ? "O seu pedido de acesso ao Diakon6 não foi aprovado. Se acha que foi engano, pode pedir de novo."
          : "O seu pedido de acesso foi enviado. Assim que for aprovado, você recebe um aviso e pode cadastrar a sua igreja aqui."}
      </p>
      <div className="church-request-card">
        <span className={`church-mark ${refused ? "refused" : "waiting"}`} aria-hidden="true">
          {refused ? <ShieldX size={18} /> : <Clock size={18} />}
        </span>
        <span className="church-text">
          <strong>{request.user_name}</strong>
          <small>{request.email}</small>
        </span>
        <span className={`church-role ${refused ? "refused" : "waiting"}`}>
          {refused ? "Não aprovado" : "Em análise"}
        </span>
      </div>
      {refused && <AskAgain label="Pedir acesso de novo" />}
      <MemberHint email={email} />
    </div>
  );
}

/** Sends a new access request (after a refusal, or to register another church). */
function AskAgain({ label }: { label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function ask() {
    setBusy(true);
    try {
      await requestAccess();
      toast.success("Pedido enviado. Avisamos quando for aprovado.");
      await router.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar o pedido.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      variant="outline"
      size="lg"
      className="w-full h-12 church-new"
      onClick={() => void ask()}
      disabled={busy}
    >
      {busy ? (
        <Busy>Enviando…</Busy>
      ) : (
        <>
          <Send />
          {label}
        </>
      )}
    </Button>
  );
}

/** For people who expected to see their church: the e-mail they signed in with. */
function MemberHint({ email }: { email: string }) {
  return (
    <p className="church-member-hint">
      Já faz parte de uma igreja? Peça ao administrador para cadastrar você em Membros com o e-mail{" "}
      <strong>{email}</strong>, e ela aparece aqui.
    </p>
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
        {firstTime && !church ? "Acesso aprovado" : church ? "Dados da igreja" : "Nova igreja"}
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
