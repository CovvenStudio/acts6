import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  Check,
  ChevronRight,
  Church,
  Clock,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Busy, LogoSpinner } from "@/components/loader";
import { Brand, Field } from "@/components/junta-common";
import { AuthStory } from "@/components/auth-story";
import {
  createChurch,
  decideChurchRequest,
  enterChurch,
  getSession,
  listChurches,
  requestChurch,
  signOut,
  updateChurch,
} from "@/lib/junta.functions";
import { askConfirm } from "@/lib/confirm";
import type { ChurchChoice, ChurchRequest } from "@/lib/junta-types";
import { pageHead } from "@/lib/metadata";

// After sign-in: choose which church to open, or ask to register one. New churches need the
// approval of the system owners (ADMIN_EMAILS), who register directly. Each church's data is separate.
export const Route = createFileRoute("/igrejas")({
  beforeLoad: async () => {
    if (!(await getSession())) throw redirect({ to: "/entrar" });
  },
  loader: () => listChurches(),
  head: () => pageHead("Sua igreja", "Escolha a igreja ou peça o cadastro de uma nova."),
  component: Churches,
});

/** null: the list; "new": register (or ask for) a church; a church: complete or change its details. */
type Editing = null | "new" | ChurchChoice;

function Churches() {
  const { name, email, churches, owner, request, pending } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const waiting = request?.status === "pending" ? request : null;
  const [editing, setEditing] = useState<Editing>(churches.length || waiting ? null : "new");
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
            owner={owner}
            email={email}
            draft={editing === "new" ? (waiting ?? request) : null}
            firstTime={!churches.length}
            onCancel={churches.length || waiting ? () => setEditing(null) : undefined}
            onSaved={async (id) => {
              if (editing === "new" && owner) {
                // createChurch already opened it in this session.
                queryClient.clear();
                await navigate({ to: "/inicio" });
              } else if (editing !== "new" && editing.needs_setup) await open(id);
              else {
                await router.invalidate();
                setEditing(null);
              }
            }}
          />
        ) : !churches.length && waiting ? (
          <Waiting request={waiting} email={email} onChange={() => setEditing("new")} />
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
            {waiting && (
              <div className="church-request-note">
                <Clock size={15} aria-hidden="true" />
                <span>
                  O pedido para cadastrar <strong>{waiting.church_name}</strong> aguarda aprovação.
                </span>
              </div>
            )}
            <Button
              variant="outline"
              size="lg"
              className="w-full h-12 church-new"
              onClick={() => setEditing("new")}
            >
              <Plus />
              {owner
                ? "Cadastrar uma igreja"
                : waiting
                  ? "Alterar o pedido"
                  : "Pedir uma nova igreja"}
            </Button>
            {owner && <Requests pending={pending} />}
          </div>
        )}
        <div className="church-gate-foot">
          <button type="button" onClick={() => void leave()}>
            <LogOut size={14} />
            Sair
          </button>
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

/** Someone with no church who already asked for one: what was asked and what happens next. */
function Waiting({
  request,
  email,
  onChange,
}: {
  request: ChurchRequest;
  email: string;
  onChange: () => void;
}) {
  return (
    <div className="auth-form">
      <div className="page-eyebrow">Pedido enviado</div>
      <h1>Aguardando aprovação</h1>
      <p>
        Recebemos o pedido para cadastrar a sua igreja. Quando for aprovado, você recebe um aviso e
        a igreja aparece aqui, pronta a usar.
      </p>
      <div className="church-request-card">
        <span className="church-mark" aria-hidden="true">
          <Church size={18} />
        </span>
        <span className="church-text">
          <strong>{request.church_name}</strong>
          <small>{request.address}</small>
        </span>
        <span className="church-role waiting">
          <Clock size={12} />
          Em análise
        </span>
      </div>
      <Button variant="outline" size="lg" className="w-full h-12" onClick={onChange}>
        <Pencil />
        Alterar o pedido
      </Button>
      <MemberHint email={email} />
    </div>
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

/** System owners: requests to register a church, to approve or refuse. */
function Requests({ pending }: { pending: ChurchRequest[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(request: ChurchRequest, approve: boolean) {
    if (
      !approve &&
      !(await askConfirm(`Recusar o cadastro de ${request.church_name}?`, {
        confirmLabel: "Recusar",
        danger: true,
      }))
    )
      return;
    setBusy(request.id);
    try {
      await decideChurchRequest({ data: { id: request.id, approve } });
      toast.success(
        approve
          ? `${request.church_name} foi cadastrada. ${request.user_name.split(" ")[0]} é o administrador.`
          : "Pedido recusado.",
      );
      await router.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível decidir o pedido.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="church-requests" aria-labelledby="pedidos">
      <h2 id="pedidos">
        Pedidos de novas igrejas
        {pending.length > 0 && <span className="church-requests-count">{pending.length}</span>}
      </h2>
      {!pending.length ? (
        <p className="church-requests-empty">Nenhum pedido à espera.</p>
      ) : (
        <ul>
          {pending.map((r) => (
            <li key={r.id} className="church-request">
              <div className="church-request-head">
                <strong>{r.church_name}</strong>
                <small>{r.address}</small>
              </div>
              <div className="church-request-who">
                Pedido por <strong>{r.user_name}</strong> · {r.email}
                <br />
                {new Date(r.created_at).toLocaleDateString("pt-BR", {
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
              <div className="church-request-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void decide(r, false)}
                  disabled={Boolean(busy)}
                >
                  <X />
                  Recusar
                </Button>
                <Button size="sm" onClick={() => void decide(r, true)} disabled={Boolean(busy)}>
                  {busy === r.id ? (
                    <Busy>Aprovando…</Busy>
                  ) : (
                    <>
                      <Check />
                      Aprovar
                    </>
                  )}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ChurchForm({
  church,
  owner,
  email,
  draft,
  firstTime,
  onCancel,
  onSaved,
}: {
  church: ChurchChoice | null;
  owner: boolean;
  email: string;
  /** The person's last request, to start from when asking again. */
  draft: ChurchRequest | null;
  firstTime: boolean;
  onCancel?: (() => void) | undefined;
  onSaved: (id: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const setup = church?.needs_setup;
  // A new church from anyone but the system owners is a request, approved later.
  const asking = !church && !owner;
  const refused = asking && draft?.status === "refused";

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
      else if (asking) {
        await requestChurch({ data: values });
        toast.success("Pedido enviado. Avisamos quando for aprovado.");
      } else id = await createChurch({ data: values });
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
            : asking
              ? "Peça o cadastro da sua igreja"
              : firstTime
                ? "Cadastre a sua igreja"
                : "Cadastrar igreja"}
      </h1>
      <p>
        {setup
          ? "Os dados que já usa ficam todos aqui. Falta só o nome e a morada da igreja."
          : church
            ? "O nome e a morada aparecem para todos os membros desta igreja."
            : asking
              ? "Cada nova igreja é aprovada antes de começar. Depois da aprovação, você será o administrador e cadastra os membros."
              : "Você será o administrador. Depois, cadastre os membros em Membros: quem tiver e-mail entra com a própria conta Google e vê só esta igreja."}
      </p>
      {refused && (
        <div role="status" className="auth-message bg-danger-soft text-destructive church-refused">
          O pedido para cadastrar <strong>{draft.church_name}</strong> não foi aprovado. Pode enviar
          um novo pedido.
        </div>
      )}
      <Field label="Nome da igreja">
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          autoComplete="organization"
          defaultValue={setup ? "" : (church?.name ?? draft?.church_name)}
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
            defaultValue={church?.address ?? draft?.address}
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
            <Busy>{asking ? "Enviando…" : "Salvando…"}</Busy>
          ) : church ? (
            setup ? (
              "Salvar e entrar"
            ) : (
              "Salvar"
            )
          ) : asking ? (
            "Enviar pedido"
          ) : (
            "Cadastrar e entrar"
          )}
        </Button>
      </div>
      {asking && firstTime && <MemberHint email={email} />}
    </form>
  );
}
