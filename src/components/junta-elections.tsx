import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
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
  onSelect,
}: {
  selected: string | undefined;
  onSelect: (id: string | undefined) => void;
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
    <ElectionRoom id={selected} onBack={() => onSelect(undefined)} />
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
function ElectionList({ onOpen }: { onOpen: (id: string) => void }) {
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
            onOpen(id);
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

/** A member's photo for a name written in the election, when it matches someone. */
function usePhotos() {
  const { data } = useJunta();
  const photos = new Map(
    data.members.filter((m) => m.photo_url).map((m) => [nameKey(m.name), m.photo_url]),
  );
  return (name: string) => photos.get(nameKey(name)) ?? null;
}
function useMemberNames() {
  const { data } = useJunta();
  return [...new Set(data.members.filter((m) => m.active).map((m) => m.name))].sort();
}

type Run = (key: string, action: () => Promise<unknown>, done: string) => Promise<boolean>;
type StepProps = { view: ElectionView; busy: string | null; run: Run; closed: boolean };

function ElectionRoom({ id, onBack }: { id: string; onBack: () => void }) {
  const { data } = useJunta();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["election", id],
    queryFn: () => getElection({ data: { id } }),
    // Live during the meeting: everyone follows the same session.
    refetchInterval: (q) => (q.state.data?.phase === "draft" ? 8_000 : 3_000),
  });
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

  const stepIndex = steps.findIndex((s) => s.phase === view.phase);
  const closed = remaining !== null && remaining <= 0;
  const seats = view.positions.reduce((n, p) => n + p.seats, 0);
  const props = { view, busy, run, closed };

  return (
    <div className="election-room">
      <header className="election-hero">
        <div className="election-hero-top">
          <button type="button" className="election-back" onClick={onBack}>
            <ArrowLeft size={15} />
            Eleições
          </button>
          {data.admin && (
            <div className="election-hero-actions">
              {view.phase === "draft" && (
                <button type="button" onClick={() => setEditing(true)}>
                  <Pencil size={14} />
                  Editar
                </button>
              )}
              <button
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
                    await run("delete", () => deleteElection({ data: { id } }), "Eleição excluída.")
                  )
                    onBack();
                }}
              >
                <Trash2 size={14} />
                Excluir
              </button>
            </div>
          )}
        </div>
        <div className="election-hero-main">
          <div>
            <PhaseBadge phase={view.phase} />
            <h1>{view.title}</h1>
            <p>
              {view.positions.length === 1 ? "1 cargo" : `${view.positions.length} cargos`} ·{" "}
              {seatsLabel(seats)}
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

      {data.admin && <AdminPanel {...props} />}

      {view.phase === "draft" && <DraftStep {...props} />}
      {view.phase === "nominating" && <NominatingStep {...props} />}
      {view.phase === "nominations_closed" && <CandidatesStep {...props} />}
      {view.phase === "voting" && <Ballot {...props} />}
      {view.phase === "voting_closed" && <ResultsStep {...props} />}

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

// ---- Admin controls, apart from what everyone sees ----
function AdminPanel({ view, busy, run }: StepProps) {
  const [minutes, setMinutes] = useState("5");
  const [voteMinutes, setVoteMinutes] = useState("");
  const allNominations = view.positions.every((p) => view.nominations_revealed.includes(p.id));
  const allResults = view.positions.every((p) => view.revealed.includes(p.id));
  const ids = view.positions.map((p) => p.id);

  let body: React.ReactNode = null;
  if (view.phase === "draft")
    body = (
      <>
        <div className="election-admin-text">
          <strong>Abrir as indicações</strong>
          <span>Cada pessoa escreve quem deseja para cada cargo, no tempo que definir.</span>
        </div>
        <div className="election-admin-row">
          <MinutesInput value={minutes} onChange={setMinutes} />
          <Button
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
        </div>
      </>
    );
  else if (view.phase === "nominating")
    body = (
      <>
        <div className="election-admin-text">
          <strong>
            {view.nominators === 1 ? "1 pessoa indicou" : `${view.nominators} pessoas indicaram`}
          </strong>
          <span>Ao encerrar, só você vê os nomes; depois revela cargo a cargo.</span>
        </div>
        <Button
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
      </>
    );
  else if (view.phase === "nominations_closed")
    body = view.candidates_confirmed ? (
      <>
        <div className="election-admin-text">
          <strong>Abrir a votação</strong>
          <span>Voto secreto, cargo a cargo. Defina um tempo ou deixe sem limite.</span>
        </div>
        <div className="election-admin-row">
          <MinutesInput value={voteMinutes} onChange={setVoteMinutes} optional />
          <Button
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
        </div>
      </>
    ) : (
      <>
        <div className="election-admin-text">
          <strong>Revele as indicações e escolha os candidatos</strong>
          <span>
            {view.nominators === 1 ? "1 pessoa indicou" : `${view.nominators} pessoas indicaram`}.
            Os nomes só aparecem a todos quando revelar.
          </span>
        </div>
        {!allNominations && (
          <Button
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
        )}
      </>
    );
  else if (view.phase === "voting")
    body = (
      <>
        <div className="election-admin-text">
          <strong>Votos recebidos</strong>
          <span className="election-admin-tally">
            {view.positions.map((p) => (
              <span key={p.id}>
                {p.name} <b>{view.voters[p.id] ?? 0}</b>
              </span>
            ))}
          </span>
        </div>
        <Button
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
      </>
    );
  else
    body = (
      <>
        <div className="election-admin-text">
          <strong>{allResults ? "Todos os resultados revelados" : "Revele os resultados"}</strong>
          <span>
            {allResults
              ? "Todos já veem os eleitos de cada cargo."
              : "Cargo a cargo, abaixo, ou todos de uma vez. Aparecem no ecrã de todos."}
          </span>
        </div>
        {!allResults && (
          <Button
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
        )}
      </>
    );

  return (
    <section className="election-admin" aria-label="Painel do administrador">
      <span className="election-admin-label">
        <ShieldCheck size={13} /> Só para administradores
      </span>
      <div className="election-admin-body">{body}</div>
    </section>
  );
}

// ---- Before the meeting ----
function DraftStep({ view }: StepProps) {
  const { data } = useJunta();
  return (
    <section className="election-sheet">
      {!data.admin && (
        <div className="election-waiting">
          <span>
            <Clock size={22} />
          </span>
          <strong>A eleição ainda não começou</strong>
          <p>As indicações abrem durante a reunião. Esta página atualiza sozinha.</p>
        </div>
      )}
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
function Tally({
  rows,
  unit,
  total,
  winners = 0,
}: {
  rows: { name: string; count: number }[];
  unit: [string, string];
  total: number;
  winners?: number;
}) {
  const photo = usePhotos();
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
          <li key={r.name} className={elected ? "elected" : tied ? "tied" : ""}>
            <span className="election-rank">{i + 1}</span>
            <Avatar name={r.name} photo={photo(r.name)} variant={i} />
            <span className="election-tally-name">
              <strong>{r.name}</strong>
              {elected && (
                <span className="election-tag elected">
                  <Trophy size={11} /> Eleito
                </span>
              )}
              {tied && <span className="election-tag tied">Empate</span>}
            </span>
            <span className="election-tally-count">
              <b>{r.count}</b> {r.count === 1 ? unit[0] : unit[1]}
            </span>
            <span className="election-tally-bar" aria-hidden="true">
              <span style={{ width: `${Math.max(pct, r.count ? 3 : 0)}%` }} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function RevealButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <Button size="sm" variant="outline" onClick={onClick} disabled={busy}>
      <Eye />
      Revelar
    </Button>
  );
}
function Locked({ children }: { children: React.ReactNode }) {
  return (
    <p className="election-locked">
      <Lock size={14} /> {children}
    </p>
  );
}

function CandidatesStep(props: StepProps) {
  const { view, busy, run } = props;
  const { data } = useJunta();
  const results = view.nomination_results ?? {};
  return (
    <>
      <section className="election-sheet">
        <div className="election-sheet-head">
          <div>
            <h2>Resultado das indicações</h2>
            <p>
              {view.nominators === 1 ? "1 pessoa indicou" : `${view.nominators} pessoas indicaram`}
            </p>
          </div>
        </div>
        {view.positions.map((p, i) => {
          const shown = view.nominations_revealed.includes(p.id);
          const rows = results[p.id];
          return (
            <div key={p.id} className="election-block">
              <div className="election-block-head">
                <span className="election-num">{i + 1}</span>
                <strong>{p.name}</strong>
                <small>{seatsLabel(p.seats)}</small>
                {data.admin &&
                  (shown ? (
                    <span className="election-shown">
                      <Eye size={13} /> Revelado
                    </span>
                  ) : (
                    <RevealButton
                      busy={Boolean(busy)}
                      onClick={() =>
                        run(
                          `reveal-n-${p.id}`,
                          () => revealNominations({ data: { id: view.id, position_ids: [p.id] } }),
                          `Indicações de ${p.name} reveladas.`,
                        )
                      }
                    />
                  ))}
              </div>
              {rows ? (
                <Tally
                  rows={rows.map((r) => ({ name: r.name, count: r.count }))}
                  unit={["indicação", "indicações"]}
                  total={view.nominators}
                />
              ) : (
                <Locked>Por revelar</Locked>
              )}
            </div>
          );
        })}
      </section>
      {data.admin ? (
        <CandidatePicker {...props} />
      ) : view.candidates_confirmed ? (
        <CandidateList view={view} />
      ) : (
        <div className="election-sheet">
          <div className="election-waiting">
            <span>
              <Users size={22} />
            </span>
            <strong>Escolha dos candidatos</strong>
            <p>O administrador está a definir quem vai a votos. A votação abre em seguida.</p>
          </div>
        </div>
      )}
    </>
  );
}

function CandidateList({ view }: { view: ElectionView }) {
  const photo = usePhotos();
  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <div>
          <h2>Candidatos</h2>
          <p>A votação abre em breve.</p>
        </div>
      </div>
      {view.positions.map((p, i) => (
        <div key={p.id} className="election-block">
          <div className="election-block-head">
            <span className="election-num">{i + 1}</span>
            <strong>{p.name}</strong>
            <small>{seatsLabel(p.seats)}</small>
          </div>
          <ul className="election-people">
            {(view.candidates[p.id] ?? []).map((c, j) => (
              <li key={c.id}>
                <Avatar name={c.name} photo={photo(c.name)} variant={j} />
                {c.name}
              </li>
            ))}
          </ul>
        </div>
      ))}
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
                {list.length} {list.length === 1 ? "candidato" : "candidatos"}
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
                          {o.count
                            ? `${o.count} ${o.count === 1 ? "indicação" : "indicações"}`
                            : "Acrescentado"}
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
function ResultsStep({ view, busy, run }: StepProps) {
  const { data } = useJunta();
  return (
    <section className="election-sheet">
      <div className="election-sheet-head">
        <div>
          <h2>Resultados</h2>
          <p>
            {view.positions.every((p) => view.revealed.includes(p.id))
              ? "Todos os cargos revelados."
              : "Aparecem aqui à medida que forem revelados."}
          </p>
        </div>
      </div>
      {view.positions.map((p, i) => {
        const shown = view.revealed.includes(p.id);
        const rows = view.results[p.id];
        const voters = view.voters[p.id] ?? 0;
        return (
          <div key={p.id} className={`election-block ${shown ? "revealed" : ""}`}>
            <div className="election-block-head">
              <span className="election-num">{i + 1}</span>
              <strong>{p.name}</strong>
              <small>
                {seatsLabel(p.seats)} · {voters === 1 ? "1 votante" : `${voters} votantes`}
              </small>
              {data.admin && !shown && (
                <RevealButton
                  busy={Boolean(busy)}
                  onClick={() =>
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
              <Tally
                rows={rows.map((r) => ({ name: r.name, count: r.votes }))}
                unit={["voto", "votos"]}
                total={voters}
                winners={p.seats}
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
