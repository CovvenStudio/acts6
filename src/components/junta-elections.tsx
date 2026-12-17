import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Maximize,
  MonitorPlay,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  Vote,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Avatar, Empty, Field, Modal, Submit } from "./junta-common";
import { Busy } from "./loader";
import { askConfirm } from "@/lib/confirm";
import {
  castVote,
  closeNominations,
  closeVoting,
  deleteElection,
  getElection,
  listElections,
  openNominations,
  openVoting,
  revealNominations,
  revealResults,
  saveElection,
  saveNominations,
  setCandidates,
} from "@/lib/elections.functions";
import {
  electionPhaseLabel,
  type Election,
  type ElectionPhase,
  type ElectionPosition,
  type ElectionView,
} from "@/lib/junta-types";

const seatsLabel = (n: number) => (n === 1 ? "1 vaga" : `${n} vagas`);
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Eleições: the list, or one election when `selected` is set. */
export function Elections({
  selected,
  control = false,
  onSelect,
}: {
  selected: string | undefined;
  /** The admins' panel instead of what everyone sees. */
  control?: boolean;
  onSelect: (id: string | undefined, control?: boolean) => void;
}) {
  const { data } = useJunta();
  if (data.demo)
    return (
      <>
        <ElectionsHeading />
        <Empty title="Eleições na versão com login">
          Cargos, indicações com tempo, escolha dos candidatos, votação secreta e revelação dos
          resultados cargo a cargo. Entre com Google para usar.
        </Empty>
      </>
    );
  return selected ? (
    <ElectionRoom
      key={`${selected}-${control}`}
      id={selected}
      control={control && data.admin}
      onBack={() => onSelect(undefined)}
      onControl={(on) => onSelect(selected, on)}
    />
  ) : (
    <ElectionList onOpen={onSelect} />
  );
}

function ElectionsHeading({ action }: { action?: React.ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        <h1 className="welcome-heading">Eleições</h1>
        <p className="heading-subtitle">Cargos, indicações e votação secreta, durante a reunião</p>
      </div>
      {action}
    </div>
  );
}

function PhaseBadge({ phase }: { phase: ElectionPhase }) {
  const live = phase === "nominating" || phase === "voting";
  return (
    <span className={`election-phase phase-${phase}`}>
      {live && <span className="election-live" aria-hidden="true" />}
      {electionPhaseLabel[phase]}
    </span>
  );
}

// ---- List ----
function ElectionList({ onOpen }: { onOpen: (id: string, control?: boolean) => void }) {
  const { data } = useJunta();
  const elections = useQuery({
    queryKey: ["elections"],
    queryFn: () => listElections(),
    refetchInterval: 10_000,
  });
  const [creating, setCreating] = useState(false);
  return (
    <>
      <ElectionsHeading
        action={
          data.admin && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Nova eleição
            </Button>
          )
        }
      />
      {elections.isPending ? (
        <p className="approvals-loading">
          <Busy>Carregando eleições…</Busy>
        </p>
      ) : !elections.data?.length ? (
        <Empty title="Nenhuma eleição ainda">
          {data.admin
            ? "Crie uma eleição com os cargos a eleger. Durante a reunião, abra as indicações e depois a votação."
            : "Quando o administrador abrir uma eleição, ela aparece aqui."}
        </Empty>
      ) : (
        <ul className="election-list">
          {elections.data.map((e) => (
            <li key={e.id}>
              <button type="button" className="election-item" onClick={() => onOpen(e.id)}>
                <span className="election-item-icon" aria-hidden="true">
                  <Vote size={20} />
                </span>
                <span className="election-item-text">
                  <strong>{e.title}</strong>
                  <small>
                    {e.positions.map((p) => p.name).join(" · ")} ·{" "}
                    {new Date(e.created_at).toLocaleDateString("pt-BR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </small>
                </span>
                <PhaseBadge phase={e.phase} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {creating && (
        <ElectionForm
          election={null}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            onOpen(id, true);
          }}
        />
      )}
    </>
  );
}

// ---- Create / edit (before the indicações) ----
function ElectionForm({
  election,
  onClose,
  onSaved,
}: {
  election: Election | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(election?.title ?? "");
  const [positions, setPositions] = useState<ElectionPosition[]>(
    election?.positions ?? [{ id: crypto.randomUUID(), name: "", seats: 1 }],
  );
  const [busy, setBusy] = useState(false);
  const change = (id: string, patch: Partial<ElectionPosition>) =>
    setPositions((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const id = await saveElection({
        data: {
          ...(election ? { id: election.id } : {}),
          title,
          positions: positions.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["elections"] });
      await queryClient.invalidateQueries({ queryKey: ["election", id] });
      toast.success(election ? "Eleição salva." : "Eleição criada.");
      onSaved(id);
    } catch (err) {
      toast.error(errorText(err, "Não foi possível salvar a eleição."));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={election ? "Editar eleição" : "Nova eleição"}
      description="Os cargos a eleger e quantas pessoas são eleitas para cada um"
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Nome da eleição">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            maxLength={100}
            placeholder="Ex.: Eleição de oficiais 2027"
            autoFocus
          />
        </Field>
        <div className="field">Cargos</div>
        <ul className="election-positions-edit">
          {positions.map((p, i) => (
            <li key={p.id}>
              <input
                value={p.name}
                onChange={(e) => change(p.id, { name: e.target.value })}
                placeholder={i === 0 ? "Ex.: Presbítero" : "Cargo"}
                maxLength={60}
                aria-label={`Cargo ${i + 1}`}
                required={i === 0}
              />
              <label className="election-seats">
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={p.seats}
                  onChange={(e) =>
                    change(p.id, { seats: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })
                  }
                  aria-label={`Vagas para ${p.name || `cargo ${i + 1}`}`}
                />
                <span>{p.seats === 1 ? "vaga" : "vagas"}</span>
              </label>
              <button
                type="button"
                className="election-remove"
                onClick={() => setPositions((list) => list.filter((x) => x.id !== p.id))}
                disabled={positions.length === 1}
                aria-label={`Remover ${p.name || "cargo"}`}
                title="Remover cargo"
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setPositions((list) => [...list, { id: crypto.randomUUID(), name: "", seats: 1 }])
          }
        >
          <Plus />
          Acrescentar cargo
        </Button>
        <Submit busy={busy} label={election ? "Salvar" : "Criar eleição"} onCancel={onClose} />
      </form>
    </Modal>
  );
}

// ---- One election ----
const steps: { phase: ElectionPhase; label: string }[] = [
  { phase: "draft", label: "Cargos" },
  { phase: "nominating", label: "Indicações" },
  { phase: "nominations_closed", label: "Candidatos" },
  { phase: "voting", label: "Votação" },
  { phase: "voting_closed", label: "Resultados" },
];

/** Time left in the session, on the server's clock. */
function useRemaining(view: ElectionView | undefined, fetchedAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!view?.ends_at) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [view?.ends_at]);
  if (!view?.ends_at) return null;
  const offset = Date.parse(view.now) - fetchedAt;
  return Math.max(0, Date.parse(view.ends_at) - (now + offset));
}
const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const nameKey = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Photo = (name: string) => string | null;
/** A member's photo for a name written in the election, when it matches someone. */
function usePhotos(): Photo {
  const { data } = useJunta();
  const photos = new Map(
    data.members.filter((m) => m.photo_url).map((m) => [nameKey(m.name), m.photo_url]),
  );
  return (name) => photos.get(nameKey(name)) ?? null;
}
function useMemberNames() {
  const { data } = useJunta();
  return [...new Set(data.members.filter((m) => m.active).map((m) => m.name))].sort();
}

type Run = (key: string, action: () => Promise<unknown>, done: string) => Promise<boolean>;
type StepProps = {
  view: ElectionView;
  busy: string | null;
  run: Run;
  closed: boolean;
  control: boolean;
};

function useElection(id: string, mode: "vote" | "control" | "screen") {
  return useQuery({
    queryKey: ["election", id, mode],
    queryFn: () => getElection({ data: { id, mode } }),
    // Live during the meeting: everyone follows the same session.
    refetchInterval: (q) =>
      q.state.data?.phase === "draft" ? 8_000 : mode === "screen" ? 2_000 : 3_000,
  });
}
const screenPath = (id: string) => `/apuracao/${id}`;

function ElectionRoom({
  id,
  control,
  onBack,
  onControl,
}: {
  id: string;
  control: boolean;
  onBack: () => void;
  onControl: (on: boolean) => void;
}) {
  const { data } = useJunta();
  const queryClient = useQueryClient();
  const query = useElection(id, control ? "control" : "vote");
  const view = query.data;
  const remaining = useRemaining(view, query.dataUpdatedAt);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  /** Runs a step, then reloads the election for everyone on this screen. */
  const run: Run = async (key, action, done) => {
    setBusy(key);
    try {
      await action();
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: ["elections"] }),
        queryClient.invalidateQueries({ queryKey: ["election", id] }),
      ]);
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(errorText(e, "Não foi possível concluir."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (query.isPending)
    return (
      <p className="approvals-loading">
        <Busy>Carregando eleição…</Busy>
      </p>
    );
  if (!view)
    return (
      <>
        <button type="button" className="election-back" onClick={onBack}>
          <ArrowLeft size={15} />
          Eleições
        </button>
        <Empty title="Eleição não encontrada">Ela pode ter sido excluída.</Empty>
      </>
    );

  const closed = remaining !== null && remaining <= 0;
  const props: StepProps = { view, busy, run, closed, control };

  return (
    <div className={`election-room ${control ? "is-control" : ""}`}>
      <Hero
        view={view}
        remaining={remaining}
        eyebrow={control ? "Painel de controle" : null}
        top={
          <>
            <button type="button" className="election-back" onClick={onBack}>
              <ArrowLeft size={15} />
              Eleições
            </button>
            {data.admin && (
              <div className="election-hero-actions">
                {control ? (
                  <>
                    {view.phase === "draft" && (
                      <button type="button" aria-label="Editar" onClick={() => setEditing(true)}>
                        <Pencil size={14} />
                        <span>Editar</span>
                      </button>
                    )}
                    <button
                      aria-label="Excluir"
                      type="button"
                      onClick={async () => {
                        if (
                          !(await askConfirm(
                            `Excluir "${view.title}"? Indicações e votos são apagados.`,
                            { confirmLabel: "Excluir", danger: true },
                          ))
                        )
                          return;
                        if (
                          await run(
                            "delete",
                            () => deleteElection({ data: { id } }),
                            "Eleição excluída.",
                          )
                        )
                          onBack();
                      }}
                    >
                      <Trash2 size={14} />
                      <span>Excluir</span>
                    </button>
                  </>
                ) : (
                  <button type="button" className="strong" onClick={() => onControl(true)}>
                    <ShieldCheck size={14} />
                    Painel de controle
                  </button>
                )}
              </div>
            )}
          </>
        }
      />

      {control ? (
        <>
          <ControlStep {...props} />
          {view.phase === "draft" && <PositionsSheet view={view} />}
          {view.phase === "nominations_closed" && (
            <>
              <NominationResults {...props} />
              <CandidatePicker {...props} />
            </>
          )}
          {view.phase === "voting_closed" && <ResultsSheet {...props} />}
          <ScreenSheet id={id} />
          <button type="button" className="election-switch" onClick={() => onControl(false)}>
            <Vote size={15} />
            Ver como participante (o meu boletim)
          </button>
        </>
      ) : (
        <>
          {view.phase === "draft" && (
            <>
              <Waiting icon={<Clock size={22} />} title="A eleição ainda não começou">
                As indicações abrem durante a reunião. Esta página atualiza sozinha.
              </Waiting>
              <PositionsSheet view={view} />
            </>
          )}
          {view.phase === "nominating" && <NominatingStep {...props} />}
          {view.phase === "nominations_closed" && (
            <>
              <NominationResults {...props} />
              {!view.candidates_confirmed && (
                <Waiting icon={<Users size={22} />} title="Escolha dos candidatos">
                  O administrador está a definir quem vai a votos. A votação abre em seguida.
                </Waiting>
              )}
            </>
          )}
          {view.phase === "voting" && <Ballot {...props} />}
          {view.phase === "voting_closed" && <ResultsSheet {...props} />}
        </>
      )}

      {editing && (
        <ElectionForm
          election={view}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void query.refetch();
          }}
        />
      )}
    </div>
  );
}

/** The dark band: phase, title, timer and the five steps. */
function Hero({
  view,
  remaining,
  eyebrow,
  top,
}: {
  view: ElectionView;
  remaining: number | null;
  eyebrow: string | null;
  top: React.ReactNode;
}) {
  const stepIndex = steps.findIndex((s) => s.phase === view.phase);
  const closed = remaining !== null && remaining <= 0;
  const seats = view.positions.reduce((n, p) => n + p.seats, 0);
  return (
    <header className="election-hero">
      <div className="election-hero-top">{top}</div>
      <div className="election-hero-main">
        <div>
          <div className="election-hero-tags">
            <PhaseBadge phase={view.phase} />
            {eyebrow && (
              <span className="election-eyebrow">
                <ShieldCheck size={12} />
                {eyebrow}
              </span>
            )}
          </div>
          <h1>{view.title}</h1>
          <p>
            {plural(view.positions.length, "cargo", "cargos")} · {seatsLabel(seats)}
          </p>
        </div>
        {remaining !== null && (
          <div
            className={`election-timer ${closed ? "over" : remaining < 60_000 ? "ending" : ""}`}
            role="timer"
          >
            <Clock size={16} aria-hidden="true" />
            <strong>{closed ? "0:00" : clock(remaining)}</strong>
            <span>{closed ? "Tempo esgotado" : "restantes"}</span>
          </div>
        )}
      </div>
      <div className="election-progress" aria-label={`Fase ${stepIndex + 1} de ${steps.length}`}>
        {steps.map((s, i) => (
          <span
            key={s.phase}
            className={i < stepIndex ? "done" : i === stepIndex ? "current" : ""}
            aria-current={i === stepIndex ? "step" : undefined}
          >
            <i />
            <em>{s.label}</em>
          </span>
        ))}
      </div>
    </header>
  );
}

function Waiting({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="election-sheet">
      <div className="election-waiting">
        <span>{icon}</span>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </section>
  );
}

/** Minutes for a session; empty means no time limit where that is allowed. */
function MinutesInput({
  value,
  onChange,
  optional = false,
}: {
  value: string;
  onChange: (v: string) => void;
  optional?: boolean;
}) {
  return (
    <label className="election-minutes">
      <input
        type="number"
        min={1}
        max={240}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={optional ? "sem limite" : ""}
        aria-label="Minutos"
      />
      <span>min</span>
    </label>
  );
}

// ---- Painel de controle ----
/** The step the admin is on: what is happening, in numbers, and the next action. */
function ControlStep({ view, busy, run }: StepProps) {
  const [minutes, setMinutes] = useState("5");
  const [voteMinutes, setVoteMinutes] = useState("");
  const ids = view.positions.map((p) => p.id);
  const nominationsShown = view.positions.filter((p) =>
    view.nominations_revealed.includes(p.id),
  ).length;
  const resultsShown = view.positions.filter((p) => view.revealed.includes(p.id)).length;

  let title = "";
  let text = "";
  let stats: { value: number | string; label: string }[] = [];
  let action: React.ReactNode = null;

  if (view.phase === "draft") {
    title = "Abrir as indicações";
    text =
      "Cada pessoa escreve quem deseja para cada cargo, no tempo que definir. Todos são avisados.";
    action = (
      <>
        <MinutesInput value={minutes} onChange={setMinutes} />
        <Button
          size="lg"
          disabled={Boolean(busy) || !(Number(minutes) >= 1)}
          onClick={() =>
            run(
              "open-nominations",
              () => openNominations({ data: { id: view.id, minutes: Number(minutes) } }),
              "Indicações abertas. Todos foram avisados.",
            )
          }
        >
          {busy === "open-nominations" ? <Busy>Abrindo…</Busy> : "Abrir indicações"}
        </Button>
      </>
    );
  } else if (view.phase === "nominating") {
    title = "Indicações em curso";
    text = "Ao encerrar, só você vê os nomes aqui; depois revela cargo a cargo.";
    stats = [
      {
        value: view.nominators,
        label: view.nominators === 1 ? "pessoa indicou" : "pessoas indicaram",
      },
    ];
    action = (
      <Button
        size="lg"
        variant="destructive"
        disabled={Boolean(busy)}
        onClick={async () => {
          if (
            !(await askConfirm("Encerrar as indicações? Ninguém mais poderá indicar.", {
              confirmLabel: "Encerrar",
            }))
          )
            return;
          await run(
            "close-nominations",
            () => closeNominations({ data: { id: view.id } }),
            "Indicações encerradas.",
          );
        }}
      >
        {busy === "close-nominations" ? <Busy>Encerrando…</Busy> : "Encerrar indicações"}
      </Button>
    );
  } else if (view.phase === "nominations_closed" && !view.candidates_confirmed) {
    title = "Revele as indicações e escolha os candidatos";
    text =
      "Os nomes só aparecem a todos (e no telão) quando revelar. Depois confirme os candidatos abaixo.";
    stats = [
      {
        value: view.nominators,
        label: view.nominators === 1 ? "pessoa indicou" : "pessoas indicaram",
      },
      { value: `${nominationsShown}/${view.positions.length}`, label: "cargos revelados" },
    ];
    action =
      nominationsShown < view.positions.length ? (
        <Button
          size="lg"
          variant="outline"
          disabled={Boolean(busy)}
          onClick={() =>
            run(
              "reveal-nominations",
              () => revealNominations({ data: { id: view.id, position_ids: ids } }),
              "Indicações reveladas a todos.",
            )
          }
        >
          <Eye />
          Revelar todas
        </Button>
      ) : null;
  } else if (view.phase === "nominations_closed") {
    title = "Abrir a votação";
    text = "Voto secreto, cargo a cargo. Defina um tempo ou deixe sem limite. Todos são avisados.";
    stats = [
      {
        value: view.positions.reduce((n, p) => n + (view.candidates[p.id]?.length ?? 0), 0),
        label: "candidatos",
      },
    ];
    action = (
      <>
        <MinutesInput value={voteMinutes} onChange={setVoteMinutes} optional />
        <Button
          size="lg"
          disabled={Boolean(busy)}
          onClick={async () => {
            if (
              !(await askConfirm("Abrir a votação? Depois disso os candidatos já não mudam.", {
                confirmLabel: "Abrir votação",
              }))
            )
              return;
            await run(
              "open-voting",
              () =>
                openVoting({
                  data: {
                    id: view.id,
                    minutes: Number(voteMinutes) >= 1 ? Number(voteMinutes) : null,
                  },
                }),
              "Votação aberta. Todos foram avisados.",
            );
          }}
        >
          {busy === "open-voting" ? <Busy>Abrindo…</Busy> : "Abrir votação"}
        </Button>
      </>
    );
  } else if (view.phase === "voting") {
    title = "Votação em curso";
    text = "Os votos ficam fechados até encerrar. Ninguém, nem você, vê em quem cada pessoa votou.";
    stats = view.positions.map((p) => ({
      value: view.voters[p.id] ?? 0,
      label: `votaram · ${p.name}`,
    }));
    action = (
      <Button
        size="lg"
        variant="destructive"
        disabled={Boolean(busy)}
        onClick={async () => {
          if (
            !(await askConfirm("Encerrar a votação? Ninguém mais poderá votar.", {
              confirmLabel: "Encerrar",
            }))
          )
            return;
          await run(
            "close-voting",
            () => closeVoting({ data: { id: view.id } }),
            "Votação encerrada.",
          );
        }}
      >
        {busy === "close-voting" ? <Busy>Encerrando…</Busy> : "Encerrar votação"}
      </Button>
    );
  } else {
    const all = resultsShown === view.positions.length;
    title = all ? "Todos os resultados revelados" : "Revele os resultados";
    text = all
      ? "Todos já veem os eleitos de cada cargo, também no telão."
      : "Só você vê os números abaixo. Revele cargo a cargo, ou todos de uma vez.";
    stats = [{ value: `${resultsShown}/${view.positions.length}`, label: "cargos revelados" }];
    action = all ? null : (
      <Button
        size="lg"
        disabled={Boolean(busy)}
        onClick={() =>
          run(
            "reveal-all",
            () => revealResults({ data: { id: view.id, position_ids: ids } }),
            "Resultados revelados a todos.",
          )
        }
      >
        <Eye />
        Revelar todos
      </Button>
    );
  }

  return (
    <section className="election-sheet control-step">
      <div className="election-sheet-head">
        <div>
          <small className="election-kicker">Agora</small>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      </div>
      {stats.length > 0 && (
        <div className="control-stats">
          {stats.map((s) => (
            <div key={s.label}>
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      )}
      {action && <div className="election-sheet-foot end">{action}</div>}
    </section>
  );
}

/** The apuração link, to show on the projector instead of anyone's screen. */
function ScreenSheet({ id }: { id: string }) {
  const url =
    typeof window === "undefined" ? screenPath(id) : `${location.origin}${screenPath(id)}`;
  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <div>
          <small className="election-kicker">Telão</small>
          <h2>Apuração</h2>
          <p>
            Abra no computador ligado ao projetor. Mostra só o que já foi revelado, sem os seus
            controles, e atualiza sozinha.
          </p>
        </div>
      </div>
      <div className="screen-link">
        <MonitorPlay size={18} aria-hidden="true" />
        <code>{url}</code>
      </div>
      <div className="election-sheet-foot end">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Link da apuração copiado.");
            } catch {
              toast.error("Não foi possível copiar. Selecione o link e copie.");
            }
          }}
        >
          <Copy />
          Copiar link
        </Button>
        <Button asChild>
          <a href={screenPath(id)} target="_blank" rel="noreferrer">
            <ExternalLink />
            Abrir apuração
          </a>
        </Button>
      </div>
    </section>
  );
}

function PositionsSheet({ view }: { view: ElectionView }) {
  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <h2>Cargos a eleger</h2>
      </div>
      <ol className="election-rows">
        {view.positions.map((p, i) => (
          <li key={p.id}>
            <span className="election-num">{i + 1}</span>
            <strong>{p.name}</strong>
            <small>{seatsLabel(p.seats)}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---- Indicações ----
function NominatingStep({ view, busy, run, closed }: StepProps) {
  const names = useMemberNames();
  const [draft, setDraft] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      view.positions.map((p) => [
        p.id,
        Array.from({ length: p.seats }, (_, i) => view.my_nominations[p.id]?.[i] ?? ""),
      ]),
    ),
  );
  const sent = Object.keys(view.my_nominations).length > 0;
  return (
    <form
      className="election-sheet"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          "nominate",
          () => saveNominations({ data: { id: view.id, nominations: draft } }),
          "Indicações enviadas.",
        );
      }}
    >
      <div className="election-sheet-head">
        <div>
          <h2>Quem você indica?</h2>
          <p>Escreva os nomes para cada cargo. Pode alterar até o tempo acabar.</p>
        </div>
      </div>
      <datalist id="election-people">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {view.positions.map((p, i) => (
        <div
          key={p.id}
          className="election-block"
          role="group"
          aria-labelledby={`nominate-${p.id}`}
        >
          <div className="election-block-head" id={`nominate-${p.id}`}>
            <span className="election-num">{i + 1}</span>
            <strong>{p.name}</strong>
            <small>{p.seats === 1 ? "1 nome" : `até ${p.seats} nomes`}</small>
          </div>
          <div className={`election-inputs ${p.seats > 1 ? "multi" : ""}`}>
            {(draft[p.id] ?? []).map((value, j) => (
              <input
                key={j}
                disabled={closed}
                list="election-people"
                value={value}
                maxLength={80}
                placeholder={p.seats > 1 ? `${j + 1}º nome` : "Nome"}
                aria-label={`${p.name}: nome ${j + 1}`}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    [p.id]: (d[p.id] ?? []).map((v, k) => (k === j ? e.target.value : v)),
                  }))
                }
              />
            ))}
          </div>
        </div>
      ))}
      <div className="election-sheet-foot">
        {closed ? (
          <span className="election-note">
            <Lock size={14} /> O tempo acabou
          </span>
        ) : sent ? (
          <span className="election-ok">
            <CheckCircle2 size={15} /> Indicações enviadas
          </span>
        ) : (
          <span className="election-note">Os nomes só são vistos depois de revelados.</span>
        )}
        <Button type="submit" size="lg" disabled={closed || Boolean(busy)}>
          {busy === "nominate" ? (
            <Busy>Enviando…</Busy>
          ) : sent ? (
            "Atualizar indicações"
          ) : (
            "Enviar indicações"
          )}
        </Button>
      </div>
    </form>
  );
}

/** Ranked names with bars (indicações or votes). */
type TallyRow = { name: string; count: number; candidate?: boolean };
function Tally({
  rows,
  unit,
  total,
  winners = 0,
  photo,
  counts = true,
}: {
  rows: TallyRow[];
  unit: [string, string];
  total: number;
  winners?: number;
  photo?: Photo;
  /** False when only the candidates may be shown, not how many indicações they had. */
  counts?: boolean;
}) {
  // Elected: the first `winners`. When the last seat is tied with the next one,
  // those tied are marked "Empate" for the meeting to decide.
  const cut = winners ? (rows[winners - 1]?.count ?? 0) : Infinity;
  const tie = winners > 0 && cut > 0 && (rows[winners]?.count ?? -1) === cut;
  if (!rows.length) return <p className="election-note pad">Ninguém foi indicado.</p>;
  return (
    <ol className="election-tally">
      {rows.map((r, i) => {
        const tied = tie && r.count === cut;
        const elected = winners > 0 && r.count > 0 && (tie ? r.count > cut : r.count >= cut);
        const pct = total ? Math.round((r.count / total) * 100) : 0;
        return (
          <li
            key={r.name}
            className={`${elected ? "elected" : tied ? "tied" : ""} ${counts ? "" : "no-count"} ${r.candidate ? "candidate" : ""}`}
          >
            <span className="election-rank">{i + 1}</span>
            <Avatar name={r.name} photo={photo?.(r.name) ?? null} variant={i} />
            <span className="election-tally-name">
              <strong>{r.name}</strong>
              {elected && (
                <span className="election-tag elected">
                  <Trophy size={11} /> Eleito
                </span>
              )}
              {tied && <span className="election-tag tied">Empate</span>}
              {r.candidate && (
                <span className="election-tag candidate">
                  <CheckCircle2 size={11} /> Candidato
                </span>
              )}
            </span>
            {counts && (
              <>
                <span className="election-tally-count">
                  {r.count || !r.candidate ? (
                    <>
                      <b>{r.count}</b> {r.count === 1 ? unit[0] : unit[1]}
                    </>
                  ) : (
                    "Acrescentado"
                  )}
                </span>
                <span className="election-tally-bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(pct, r.count ? 3 : 0)}%` }} />
                </span>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The indicações of one cargo, with the confirmed candidates marked. When the indicações
 * were not revealed, only the candidates are listed, without numbers.
 */
function nominationRows(view: ElectionView, pid: string) {
  const results = view.nomination_results?.[pid];
  const candidates = view.candidates_confirmed ? (view.candidates[pid] ?? []) : [];
  const isCandidate = (name: string) => candidates.some((c) => nameKey(c.name) === nameKey(name));
  if (results) {
    const rows: TallyRow[] = results.map((r) => ({ ...r, candidate: isCandidate(r.name) }));
    for (const c of candidates)
      if (!results.some((r) => nameKey(r.name) === nameKey(c.name)))
        rows.push({ name: c.name, count: 0, candidate: true });
    return { rows, counts: true };
  }
  if (candidates.length)
    return {
      rows: candidates.map((c) => ({ name: c.name, count: 0, candidate: true })),
      counts: false,
    };
  return null;
}

/** Blank votes of a cargo, under its result. */
function BlankLine({ count, total }: { count: number; total: number }) {
  if (!count) return null;
  return (
    <p className="election-blank">
      <span>Em branco</span>
      <b>{count}</b>
      <small>{total ? `${Math.round((count / total) * 100)}%` : ""}</small>
    </p>
  );
}

function Locked({ children }: { children: React.ReactNode }) {
  return (
    <p className="election-locked">
      <Lock size={14} /> {children}
    </p>
  );
}

/** In the panel: whether everyone already sees a cargo, and the button to reveal it. */
function RevealState({
  shown,
  busy,
  onReveal,
}: {
  shown: boolean;
  busy: boolean;
  onReveal: () => void;
}) {
  return shown ? (
    <span className="election-shown">
      <Eye size={13} /> Revelado
    </span>
  ) : (
    <span className="election-reveal">
      <span className="election-private">
        <EyeOff size={12} /> Só você vê
      </span>
      <Button size="sm" onClick={onReveal} disabled={busy}>
        <Eye />
        Revelar
      </Button>
    </span>
  );
}

function NominationResults({ view, busy, run, control }: StepProps) {
  const photo = usePhotos();
  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <div>
          <h2>Resultado das indicações</h2>
          <p>
            {plural(view.nominators, "pessoa indicou", "pessoas indicaram")}
            {view.candidates_confirmed && " · Candidatos confirmados. A votação abre em breve."}
          </p>
        </div>
      </div>
      {view.positions.map((p, i) => {
        const shown = view.nominations_revealed.includes(p.id);
        const list = nominationRows(view, p.id);
        return (
          <div key={p.id} className={`election-block ${!shown && control ? "private" : ""}`}>
            <div className="election-block-head">
              <span className="election-num">{i + 1}</span>
              <strong>{p.name}</strong>
              <small>{seatsLabel(p.seats)}</small>
              {control && (
                <RevealState
                  shown={shown}
                  busy={Boolean(busy)}
                  onReveal={() =>
                    run(
                      `reveal-n-${p.id}`,
                      () => revealNominations({ data: { id: view.id, position_ids: [p.id] } }),
                      `Indicações de ${p.name} reveladas.`,
                    )
                  }
                />
              )}
            </div>
            {list ? (
              <Tally
                rows={list.rows}
                counts={list.counts}
                unit={["indicação", "indicações"]}
                total={view.nominators}
                photo={photo}
              />
            ) : (
              <Locked>Por revelar</Locked>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Admin: picks the final candidates from the indicações (and may add names). */
function CandidatePicker({ view, busy, run }: StepProps) {
  const photo = usePhotos();
  const people = useMemberNames();
  const results = view.nomination_results ?? {};
  const [picked, setPicked] = useState<Record<string, { id?: string; name: string }[]>>(() =>
    Object.fromEntries(view.positions.map((p) => [p.id, view.candidates[p.id] ?? []])),
  );
  const [extra, setExtra] = useState<Record<string, string>>({});
  const toggle = (pid: string, name: string) =>
    setPicked((all) => {
      const list = all[pid] ?? [];
      const has = list.some((c) => nameKey(c.name) === nameKey(name));
      return {
        ...all,
        [pid]: has ? list.filter((c) => nameKey(c.name) !== nameKey(name)) : [...list, { name }],
      };
    });
  const ready = view.positions.every((p) => (picked[p.id] ?? []).length > 0);

  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <div>
          <h2>Candidatos finais</h2>
          <p>Toque nos nomes que vão a votos. Pode acrescentar quem não foi indicado.</p>
        </div>
        {view.candidates_confirmed && (
          <span className="election-ok">
            <CheckCircle2 size={15} /> Confirmados
          </span>
        )}
      </div>
      <datalist id="election-people-admin">
        {people.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {view.positions.map((p, i) => {
        const list = picked[p.id] ?? [];
        const nominated = results[p.id] ?? [];
        const options = [
          ...nominated.map((r) => ({ name: r.name, count: r.count })),
          ...list
            .filter((c) => !nominated.some((r) => nameKey(r.name) === nameKey(c.name)))
            .map((c) => ({ name: c.name, count: 0 })),
        ];
        return (
          <div key={p.id} className="election-block">
            <div className="election-block-head">
              <span className="election-num">{i + 1}</span>
              <strong>{p.name}</strong>
              <small>{seatsLabel(p.seats)}</small>
              <span className="election-picked">
                {plural(list.length, "candidato", "candidatos")}
              </span>
            </div>
            <ul className="election-options">
              {options.map((o, j) => {
                const on = list.some((c) => nameKey(c.name) === nameKey(o.name));
                return (
                  <li key={o.name}>
                    <button
                      type="button"
                      className={`election-option ${on ? "on" : ""}`}
                      aria-pressed={on}
                      onClick={() => toggle(p.id, o.name)}
                    >
                      <Avatar name={o.name} photo={photo(o.name)} variant={j} />
                      <span className="election-option-name">
                        {o.name}
                        <small>
                          {o.count ? plural(o.count, "indicação", "indicações") : "Acrescentado"}
                        </small>
                      </span>
                      <span className="election-check" aria-hidden="true">
                        {on && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <form
              className="election-add"
              onSubmit={(e) => {
                e.preventDefault();
                const name = (extra[p.id] ?? "").trim();
                if (name.length < 2) return;
                if (!list.some((c) => nameKey(c.name) === nameKey(name))) toggle(p.id, name);
                setExtra((x) => ({ ...x, [p.id]: "" }));
              }}
            >
              <input
                value={extra[p.id] ?? ""}
                onChange={(e) => setExtra((x) => ({ ...x, [p.id]: e.target.value }))}
                placeholder="Acrescentar outro nome"
                maxLength={80}
                list="election-people-admin"
                aria-label={`Acrescentar candidato a ${p.name}`}
              />
              <Button type="submit" size="sm" variant="outline">
                <Plus />
                Acrescentar
              </Button>
            </form>
          </div>
        );
      })}
      <div className="election-sheet-foot">
        <span className="election-note">
          {ready ? "Todos os cargos têm candidatos." : "Escolha pelo menos um nome em cada cargo."}
        </span>
        <Button
          size="lg"
          variant={view.candidates_confirmed ? "outline" : "default"}
          disabled={!ready || Boolean(busy)}
          onClick={() =>
            run(
              "candidates",
              () => setCandidates({ data: { id: view.id, candidates: picked } }),
              "Candidatos confirmados. Todos já os veem.",
            )
          }
        >
          {busy === "candidates" ? (
            <Busy>Confirmando…</Busy>
          ) : view.candidates_confirmed ? (
            "Atualizar candidatos"
          ) : (
            "Confirmar candidatos"
          )}
        </Button>
      </div>
    </section>
  );
}

// ---- Votação: one cargo at a time ----
function Ballot({ view, busy, run, closed }: StepProps) {
  const photo = usePhotos();
  const firstOpen = view.positions.findIndex((p) => !view.my_votes.includes(p.id));
  const [index, setIndex] = useState(Math.max(0, firstOpen));
  const [choice, setChoice] = useState<Record<string, string[]>>({});

  if (firstOpen === -1)
    return (
      <section className="election-sheet">
        <div className="ballot-done">
          <span>
            <Check size={34} strokeWidth={3} />
          </span>
          <strong>Voto concluído</strong>
          <p>
            Obrigado. O seu voto é secreto: ninguém sabe em quem votou.
            <br />
            Os resultados aparecem aqui quando forem revelados.
          </p>
        </div>
      </section>
    );

  const p = view.positions[Math.min(index, view.positions.length - 1)];
  if (!p) return null;
  const voted = view.my_votes.includes(p.id);
  const mine = choice[p.id] ?? [];
  const candidates = view.candidates[p.id] ?? [];
  const pick = (cid: string) =>
    setChoice((c) => {
      const list = c[p.id] ?? [];
      if (list.includes(cid)) return { ...c, [p.id]: list.filter((x) => x !== cid) };
      if (p.seats === 1) return { ...c, [p.id]: [cid] };
      return list.length >= p.seats ? c : { ...c, [p.id]: [...list, cid] };
    });
  const nextOpen = (after: string[]) => {
    const n = view.positions.findIndex((x) => !after.includes(x.id));
    if (n !== -1) setIndex(n);
  };

  return (
    <section className="election-sheet ballot">
      {view.positions.length > 1 && (
        <div className="ballot-tabs" role="tablist" aria-label="Cargos">
          {view.positions.map((x, i) => {
            const done = view.my_votes.includes(x.id);
            return (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={x.id === p.id}
                className={`${x.id === p.id ? "current" : ""} ${done ? "done" : ""}`}
                onClick={() => setIndex(i)}
              >
                <span>{done ? <Check size={11} strokeWidth={3} /> : i + 1}</span>
                {x.name}
              </button>
            );
          })}
        </div>
      )}
      <div className="ballot-head">
        <small>
          Cargo {view.positions.indexOf(p) + 1} de {view.positions.length}
        </small>
        <h2>{p.name}</h2>
        {!voted && (
          <p>
            {p.seats === 1 ? "Escolha 1 pessoa" : `Escolha até ${p.seats} pessoas`}
            <span className={`ballot-counter ${mine.length ? "on" : ""}`}>
              {mine.length} de {p.seats}
            </span>
          </p>
        )}
      </div>
      {voted ? (
        <div className="ballot-voted">
          <CheckCircle2 size={26} />
          <strong>Voto para {p.name} registado</strong>
          <p>O seu voto é secreto e não pode ser alterado.</p>
        </div>
      ) : closed ? (
        <Locked>A votação terminou.</Locked>
      ) : (
        <>
          <ul className="election-options big">
            {candidates.map((c, j) => {
              const on = mine.includes(c.id);
              const full = !on && p.seats > 1 && mine.length >= p.seats;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`election-option ${on ? "on" : ""}`}
                    aria-pressed={on}
                    disabled={full}
                    onClick={() => pick(c.id)}
                  >
                    <Avatar name={c.name} photo={photo(c.name)} variant={j} />
                    <span className="election-option-name">{c.name}</span>
                    <span
                      className={`election-check ${p.seats === 1 ? "round" : ""}`}
                      aria-hidden="true"
                    >
                      {on && <Check size={15} strokeWidth={3} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="ballot-foot">
            <Button
              size="lg"
              className="w-full"
              disabled={!mine.length || Boolean(busy)}
              onClick={async () => {
                const names = candidates
                  .filter((c) => mine.includes(c.id))
                  .map((c) => c.name)
                  .join(", ");
                if (
                  !(await askConfirm(
                    `Confirmar o voto para ${p.name}? ${names}. Depois de confirmado, não pode ser alterado.`,
                    { confirmLabel: "Confirmar voto" },
                  ))
                )
                  return;
                const ok = await run(
                  `vote-${p.id}`,
                  () => castVote({ data: { id: view.id, position_id: p.id, candidate_ids: mine } }),
                  `Voto para ${p.name} registado.`,
                );
                if (ok) nextOpen([...view.my_votes, p.id]);
              }}
            >
              {busy === `vote-${p.id}` ? (
                <Busy>Registando…</Busy>
              ) : mine.length ? (
                <>
                  <Vote />
                  Confirmar voto
                </>
              ) : (
                "Escolha um nome"
              )}
            </Button>
            <button
              type="button"
              className="ballot-blank"
              disabled={Boolean(busy)}
              onClick={async () => {
                if (
                  !(await askConfirm(
                    `Votar em branco para ${p.name}? Não escolhe ninguém para este cargo. Depois de confirmado, não pode ser alterado.`,
                    { confirmLabel: "Votar em branco" },
                  ))
                )
                  return;
                const ok = await run(
                  `vote-${p.id}`,
                  () => castVote({ data: { id: view.id, position_id: p.id, candidate_ids: [] } }),
                  `Voto em branco para ${p.name} registado.`,
                );
                if (ok) {
                  setChoice((c) => ({ ...c, [p.id]: [] }));
                  nextOpen([...view.my_votes, p.id]);
                }
              }}
            >
              Votar em branco
            </button>
            <span className="election-note">
              <EyeOff size={13} /> Voto secreto
            </span>
          </div>
        </>
      )}
    </section>
  );
}

// ---- Resultados ----
function ResultsSheet({ view, busy, run, control }: StepProps) {
  const photo = usePhotos();
  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <div>
          <h2>Resultados</h2>
          <p>
            {view.positions.every((p) => view.revealed.includes(p.id))
              ? "Todos os cargos revelados."
              : control
                ? "Os cargos marcados “Só você vê” ainda não foram revelados."
                : "Aparecem aqui à medida que forem revelados."}
          </p>
        </div>
      </div>
      {view.positions.map((p, i) => {
        const shown = view.revealed.includes(p.id);
        const rows = view.results[p.id];
        const voters = view.voters[p.id] ?? 0;
        return (
          <div
            key={p.id}
            className={`election-block ${shown ? "revealed" : control ? "private" : ""}`}
          >
            <div className="election-block-head">
              <span className="election-num">{i + 1}</span>
              <strong>{p.name}</strong>
              <small>
                {seatsLabel(p.seats)} · {plural(voters, "votante", "votantes")}
              </small>
              {control && (
                <RevealState
                  shown={shown}
                  busy={Boolean(busy)}
                  onReveal={() =>
                    run(
                      `reveal-${p.id}`,
                      () => revealResults({ data: { id: view.id, position_ids: [p.id] } }),
                      `Resultado de ${p.name} revelado.`,
                    )
                  }
                />
              )}
            </div>
            {rows ? (
              <>
                <Tally
                  rows={rows.map((r) => ({ name: r.name, count: r.votes }))}
                  unit={["voto", "votos"]}
                  total={voters}
                  winners={p.seats}
                  photo={photo}
                />
                <BlankLine count={view.blank[p.id] ?? 0} total={voters} />
              </>
            ) : (
              <Locked>Por revelar</Locked>
            )}
          </div>
        );
      })}
    </section>
  );
}

// ---- Apuração: the projector screen ----
/** Full screen, for the projector: only what was revealed, nothing of anyone's own. */
export function ElectionScreen({ id }: { id: string }) {
  const query = useElection(id, "screen");
  const view = query.data;
  const remaining = useRemaining(view, query.dataUpdatedAt);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  if (query.isPending)
    return (
      <main className="screen screen-center">
        <Busy>Carregando apuração…</Busy>
      </main>
    );
  if (!view)
    return (
      <main className="screen screen-center">
        <strong>Apuração indisponível</strong>
        <p>
          Entre com a sua conta, na igreja desta eleição, para ver a apuração.{" "}
          <a href="/entrar">Entrar</a>
        </p>
      </main>
    );

  const closed = remaining !== null && remaining <= 0;
  const stepIndex = steps.findIndex((s) => s.phase === view.phase);
  const live = view.phase === "nominating" || view.phase === "voting";
  const showCandidates = view.phase === "nominations_closed" && view.candidates_confirmed;

  return (
    <main className="screen">
      <header className="screen-top">
        <span className="brand-wordmark screen-brand" role="img" aria-label="diakon6" />
        <span className="screen-label">
          {live && <span className="election-live" aria-hidden="true" />}
          Apuração
        </span>
        {!full && (
          <button
            type="button"
            className="screen-full"
            onClick={() => void document.documentElement.requestFullscreen?.()}
          >
            <Maximize size={15} />
            Ecrã inteiro
          </button>
        )}
      </header>

      <section className="screen-hero">
        <div>
          <span className={`screen-phase phase-${view.phase}`}>
            {electionPhaseLabel[view.phase]}
          </span>
          <h1>{view.title}</h1>
          <div className="screen-steps">
            {steps.map((s, i) => (
              <span
                key={s.phase}
                className={i < stepIndex ? "done" : i === stepIndex ? "current" : ""}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>
        {remaining !== null && (
          <div className={`screen-timer ${closed ? "over" : remaining < 60_000 ? "ending" : ""}`}>
            <strong>{closed ? "0:00" : clock(remaining)}</strong>
            <span>{closed ? "Tempo esgotado" : "restantes"}</span>
          </div>
        )}
      </section>

      {view.phase === "draft" && (
        <div className="screen-grid">
          {view.positions.map((p) => (
            <article key={p.id} className="screen-card">
              <h2>{p.name}</h2>
              <p className="screen-sub">{seatsLabel(p.seats)}</p>
            </article>
          ))}
        </div>
      )}

      {view.phase === "nominating" && (
        <div className="screen-big">
          <strong>{view.nominators}</strong>
          <span>{view.nominators === 1 ? "pessoa já indicou" : "pessoas já indicaram"}</span>
          <p>Abra o Diakon6 no telemóvel e indique quem deseja para cada cargo.</p>
        </div>
      )}

      {view.phase === "voting" && (
        <>
          <div className="screen-grid">
            {view.positions.map((p) => (
              <article key={p.id} className="screen-card screen-count">
                <h2>{p.name}</h2>
                <strong>{view.voters[p.id] ?? 0}</strong>
                <span>{(view.voters[p.id] ?? 0) === 1 ? "voto recebido" : "votos recebidos"}</span>
              </article>
            ))}
          </div>
          <p className="screen-hint">
            Voto secreto. Os resultados aparecem quando forem revelados.
          </p>
        </>
      )}

      {view.phase === "nominations_closed" && (
        <div className="screen-grid">
          {view.positions.map((p) => {
            const list = nominationRows(view, p.id);
            return (
              <article key={p.id} className="screen-card">
                <h2>{p.name}</h2>
                <p className="screen-sub">
                  {showCandidates ? "Indicações e candidatos" : "Indicações"} ·{" "}
                  {seatsLabel(p.seats)}
                </p>
                {list ? (
                  <Tally
                    rows={list.rows}
                    counts={list.counts}
                    unit={["indicação", "indicações"]}
                    total={view.nominators}
                  />
                ) : (
                  <Locked>Por revelar</Locked>
                )}
              </article>
            );
          })}
        </div>
      )}

      {view.phase === "voting_closed" && (
        <div className="screen-grid">
          {view.positions.map((p) => {
            const rows = view.results[p.id];
            const voters = view.voters[p.id] ?? 0;
            return (
              <article key={p.id} className={`screen-card ${rows ? "revealed" : ""}`}>
                <h2>{p.name}</h2>
                <p className="screen-sub">
                  {seatsLabel(p.seats)} · {plural(voters, "votante", "votantes")}
                </p>
                {rows ? (
                  <>
                    <Tally
                      rows={rows.map((r) => ({ name: r.name, count: r.votes }))}
                      unit={["voto", "votos"]}
                      total={voters}
                      winners={p.seats}
                    />
                    <BlankLine count={view.blank[p.id] ?? 0} total={voters} />
                  </>
                ) : (
                  <Locked>Por revelar</Locked>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
