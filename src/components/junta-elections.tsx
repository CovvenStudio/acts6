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
  Trash2,
  Trophy,
  Users,
  Vote,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Empty, Field, Modal, Submit } from "./junta-common";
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

function ElectionRoom({ id, onBack }: { id: string; onBack: () => void }) {
  const { data } = useJunta();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["election", id],
    queryFn: () => getElection({ data: { id } }),
    // Live during the meeting: everyone follows the same session.
    refetchInterval: (q) => {
      const phase = q.state.data?.phase;
      return phase === "draft" ? 8_000 : 3_000;
    },
  });
  const view = query.data;
  const remaining = useRemaining(view, query.dataUpdatedAt);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  /** Runs an admin step, then reloads the election for everyone on this screen. */
  async function run(key: string, action: () => Promise<unknown>, done: string) {
    setBusy(key);
    try {
      await action();
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: ["elections"] }),
      ]);
      toast.success(done);
    } catch (e) {
      toast.error(errorText(e, "Não foi possível concluir."));
    } finally {
      setBusy(null);
    }
  }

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
  const sessionOver = remaining !== null && remaining <= 0;

  return (
    <div className="election-room">
      <button type="button" className="election-back" onClick={onBack}>
        <ArrowLeft size={15} />
        Eleições
      </button>
      <div className="election-head">
        <div>
          <h1 className="welcome-heading">{view.title}</h1>
          <p className="heading-subtitle">
            {view.positions.map((p) => `${p.name} (${seatsLabel(p.seats)})`).join(" · ")}
          </p>
        </div>
        {data.admin && (
          <div className="election-head-actions">
            {view.phase === "draft" && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil />
                Editar
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (
                  !(await askConfirm(`Excluir "${view.title}"? Indicações e votos são apagados.`, {
                    confirmLabel: "Excluir",
                    danger: true,
                  }))
                )
                  return;
                await run("delete", () => deleteElection({ data: { id } }), "Eleição excluída.");
                onBack();
              }}
            >
              <Trash2 />
              Excluir
            </Button>
          </div>
        )}
      </div>

      <ol className="election-steps" aria-label="Fases da eleição">
        {steps.map((s, i) => (
          <li
            key={s.phase}
            className={i < stepIndex ? "done" : i === stepIndex ? "current" : ""}
            aria-current={i === stepIndex ? "step" : undefined}
          >
            <span>{i < stepIndex ? <Check size={12} /> : i + 1}</span>
            <em>{s.label}</em>
          </li>
        ))}
      </ol>

      {remaining !== null && (
        <div
          className={`election-timer ${sessionOver ? "over" : remaining < 60_000 ? "ending" : ""}`}
        >
          <Clock size={18} aria-hidden="true" />
          <strong>{sessionOver ? "Tempo esgotado" : clock(remaining)}</strong>
          <span>
            {view.phase === "nominating"
              ? sessionOver
                ? "As indicações já não são aceites."
                : "para indicar os nomes"
              : sessionOver
                ? "A votação já não aceita votos."
                : "para votar"}
          </span>
        </div>
      )}

      {view.phase === "draft" && <DraftStep view={view} busy={busy} run={run} />}
      {view.phase === "nominating" && (
        <NominatingStep view={view} busy={busy} run={run} closed={sessionOver} />
      )}
      {view.phase === "nominations_closed" && <CandidatesStep view={view} busy={busy} run={run} />}
      {view.phase === "voting" && (
        <VotingStep view={view} busy={busy} run={run} closed={sessionOver} />
      )}
      {view.phase === "voting_closed" && <ResultsStep view={view} busy={busy} run={run} />}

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

type StepProps = {
  view: ElectionView;
  busy: string | null;
  run: (key: string, action: () => Promise<unknown>, done: string) => Promise<void>;
};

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

function DraftStep({ view, busy, run }: StepProps) {
  const { data } = useJunta();
  const [minutes, setMinutes] = useState("5");
  return (
    <section className="election-panel">
      <h2>Cargos a eleger</h2>
      <ul className="election-chips">
        {view.positions.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong> <small>{seatsLabel(p.seats)}</small>
          </li>
        ))}
      </ul>
      {data.admin ? (
        <div className="election-action">
          <div>
            <strong>Abrir as indicações</strong>
            <p>
              Cada pessoa escreve, para cada cargo, quem deseja indicar. Defina quanto tempo têm.
            </p>
          </div>
          <div className="election-action-row">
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
        </div>
      ) : (
        <p className="election-wait">
          <Clock size={16} /> A eleição ainda não começou. As indicações abrem durante a reunião.
        </p>
      )}
    </section>
  );
}

function NominatingStep({ view, busy, run, closed }: StepProps & { closed: boolean }) {
  const { data } = useJunta();
  const names = [...new Set(data.members.filter((m) => m.active).map((m) => m.name))].sort();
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
    <>
      <section className="election-panel">
        <div className="election-panel-head">
          <h2>As suas indicações</h2>
          <span className="election-count">
            <Users size={14} />
            {view.nominators === 1 ? "1 pessoa indicou" : `${view.nominators} pessoas indicaram`}
          </span>
        </div>
        <p className="election-hint">
          Escreva quem deseja para cada cargo. Pode alterar até o tempo acabar.
        </p>
        <datalist id="election-people">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              "nominate",
              () => saveNominations({ data: { id: view.id, nominations: draft } }),
              "Indicações guardadas.",
            );
          }}
        >
          <div className="election-nominate">
            {view.positions.map((p) => (
              <fieldset key={p.id} disabled={closed}>
                <legend>
                  {p.name} <small>{seatsLabel(p.seats)}</small>
                </legend>
                {(draft[p.id] ?? []).map((value, i) => (
                  <input
                    key={i}
                    list="election-people"
                    value={value}
                    maxLength={80}
                    placeholder={p.seats > 1 ? `Nome ${i + 1}` : "Nome"}
                    aria-label={`${p.name}: nome ${i + 1}`}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        [p.id]: (d[p.id] ?? []).map((v, j) => (j === i ? e.target.value : v)),
                      }))
                    }
                  />
                ))}
              </fieldset>
            ))}
          </div>
          <div className="election-submit-row">
            {sent && (
              <span className="election-ok">
                <CheckCircle2 size={15} /> Indicações guardadas
              </span>
            )}
            <Button type="submit" disabled={closed || Boolean(busy)}>
              {busy === "nominate" ? (
                <Busy>Guardando…</Busy>
              ) : sent ? (
                "Atualizar indicações"
              ) : (
                "Enviar indicações"
              )}
            </Button>
          </div>
        </form>
      </section>
      {data.admin && (
        <AdminBar
          text="Ao encerrar, só você vê os nomes indicados; depois revela cargo a cargo."
          label="Encerrar indicações"
          busy={busy === "close-nominations"}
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
        />
      )}
    </>
  );
}

function AdminBar({
  text,
  label,
  busy,
  disabled,
  onClick,
}: {
  text: string;
  label: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div className="election-admin-bar">
      <p>{text}</p>
      <Button variant="destructive" onClick={onClick} disabled={disabled}>
        {busy ? <Busy>Encerrando…</Busy> : label}
      </Button>
    </div>
  );
}

/** Bars of names and counts (indicações or votes). */
function Tally({
  rows,
  unit,
  winners = 0,
}: {
  rows: { name: string; count: number }[];
  unit: [string, string];
  winners?: number;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  // Elected: the first `winners`. When the last seat is tied with the next one,
  // those tied are marked "Empate" for the meeting to decide.
  const cut = winners ? (rows[winners - 1]?.count ?? 0) : Infinity;
  const tie = winners > 0 && cut > 0 && (rows[winners]?.count ?? -1) === cut;
  if (!rows.length) return <p className="election-empty">Ninguém foi indicado para este cargo.</p>;
  return (
    <ul className="election-tally">
      {rows.map((r) => {
        const tied = tie && r.count === cut;
        const elected = winners > 0 && r.count > 0 && (tie ? r.count > cut : r.count >= cut);
        return (
          <li key={r.name} className={elected ? "elected" : tied ? "tied" : ""}>
            <span className="election-tally-name">
              {elected && <Trophy size={14} aria-hidden="true" />}
              {r.name}
              {elected && <span className="election-elected">Eleito</span>}
              {tied && <span className="election-tied">Empate</span>}
            </span>
            <span className="election-tally-bar" aria-hidden="true">
              <span style={{ width: `${(r.count / max) * 100}%` }} />
            </span>
            <span className="election-tally-count">
              {r.count} {r.count === 1 ? unit[0] : unit[1]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function RevealButton({
  shown,
  busy,
  onClick,
}: {
  shown: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return shown ? (
    <span className="election-shown">
      <Eye size={13} /> Revelado
    </span>
  ) : (
    <Button size="sm" variant="outline" onClick={onClick} disabled={busy}>
      <Eye />
      Revelar
    </Button>
  );
}

function CandidatesStep({ view, busy, run }: StepProps) {
  const { data } = useJunta();
  const results = view.nomination_results ?? {};
  const allShown = view.positions.every((p) => view.nominations_revealed.includes(p.id));
  return (
    <>
      <section className="election-panel">
        <div className="election-panel-head">
          <h2>Resultado das indicações</h2>
          {data.admin && !allShown && (
            <Button
              size="sm"
              disabled={Boolean(busy)}
              onClick={() =>
                run(
                  "reveal-nominations",
                  () =>
                    revealNominations({
                      data: { id: view.id, position_ids: view.positions.map((p) => p.id) },
                    }),
                  "Indicações reveladas a todos.",
                )
              }
            >
              <Eye />
              Revelar todos
            </Button>
          )}
        </div>
        {data.admin && (
          <p className="election-hint">
            Só você vê os nomes até revelar. {view.nominators}{" "}
            {view.nominators === 1 ? "pessoa indicou" : "pessoas indicaram"}.
          </p>
        )}
        <div className="election-cards">
          {view.positions.map((p) => {
            const shown = view.nominations_revealed.includes(p.id);
            const rows = results[p.id];
            return (
              <article key={p.id} className="election-card">
                <header>
                  <h3>
                    {p.name} <small>{seatsLabel(p.seats)}</small>
                  </h3>
                  {data.admin && (
                    <RevealButton
                      shown={shown}
                      busy={Boolean(busy)}
                      onClick={() =>
                        run(
                          `reveal-n-${p.id}`,
                          () => revealNominations({ data: { id: view.id, position_ids: [p.id] } }),
                          `Indicações de ${p.name} reveladas.`,
                        )
                      }
                    />
                  )}
                </header>
                {rows ? (
                  <Tally
                    rows={rows.map((r) => ({ name: r.name, count: r.count }))}
                    unit={["indicação", "indicações"]}
                  />
                ) : (
                  <p className="election-locked">
                    <Lock size={15} /> Por revelar
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
      {data.admin ? (
        <CandidatePicker view={view} busy={busy} run={run} />
      ) : view.candidates_confirmed ? (
        <CandidateList view={view} />
      ) : (
        <p className="election-wait">
          <Clock size={16} /> O administrador está a escolher os candidatos finais.
        </p>
      )}
    </>
  );
}

function CandidateList({ view }: { view: ElectionView }) {
  return (
    <section className="election-panel">
      <h2>Candidatos</h2>
      <div className="election-cards">
        {view.positions.map((p) => (
          <article key={p.id} className="election-card">
            <header>
              <h3>
                {p.name} <small>{seatsLabel(p.seats)}</small>
              </h3>
            </header>
            <ul className="election-candidates">
              {(view.candidates[p.id] ?? []).map((c) => (
                <li key={c.id}>{c.name}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className="election-wait">
        <Clock size={16} /> A votação abre em breve.
      </p>
    </section>
  );
}

/** Admin: picks the final candidates from the indicações (and may add names). */
function CandidatePicker({ view, busy, run }: StepProps) {
  const { data } = useJunta();
  const people = [...new Set(data.members.filter((m) => m.active).map((m) => m.name))].sort();
  const results = view.nomination_results ?? {};
  const [picked, setPicked] = useState<Record<string, { id?: string; name: string }[]>>(() =>
    Object.fromEntries(view.positions.map((p) => [p.id, view.candidates[p.id] ?? []])),
  );
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [minutes, setMinutes] = useState("");
  const key = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  const toggle = (pid: string, name: string) =>
    setPicked((all) => {
      const list = all[pid] ?? [];
      const has = list.some((c) => key(c.name) === key(name));
      return {
        ...all,
        [pid]: has ? list.filter((c) => key(c.name) !== key(name)) : [...list, { name }],
      };
    });
  const ready = view.positions.every((p) => (picked[p.id] ?? []).length > 0);

  return (
    <section className="election-panel">
      <div className="election-panel-head">
        <h2>Candidatos finais</h2>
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
      <p className="election-hint">
        Marque quem vai a votos em cada cargo. Pode acrescentar um nome que não foi indicado.
      </p>
      <div className="election-cards">
        {view.positions.map((p) => {
          const list = picked[p.id] ?? [];
          const options = [
            ...(results[p.id] ?? []).map((r) => ({ name: r.name, count: r.count })),
            ...list
              .filter((c) => !(results[p.id] ?? []).some((r) => key(r.name) === key(c.name)))
              .map((c) => ({ name: c.name, count: 0 })),
          ];
          return (
            <article key={p.id} className="election-card">
              <header>
                <h3>
                  {p.name} <small>{seatsLabel(p.seats)}</small>
                </h3>
                <span className="election-count">{list.length} escolhidos</span>
              </header>
              <ul className="election-pick">
                {options.map((o) => {
                  const on = list.some((c) => key(c.name) === key(o.name));
                  return (
                    <li key={o.name}>
                      <label className={on ? "on" : ""}>
                        <input type="checkbox" checked={on} onChange={() => toggle(p.id, o.name)} />
                        <span>{o.name}</span>
                        {o.count > 0 && <small>{o.count}</small>}
                      </label>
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
                  if (!list.some((c) => key(c.name) === key(name))) toggle(p.id, name);
                  setExtra((x) => ({ ...x, [p.id]: "" }));
                }}
              >
                <input
                  value={extra[p.id] ?? ""}
                  onChange={(e) => setExtra((x) => ({ ...x, [p.id]: e.target.value }))}
                  placeholder="Acrescentar nome"
                  maxLength={80}
                  list="election-people-admin"
                  aria-label={`Acrescentar candidato a ${p.name}`}
                />
                <Button type="submit" size="sm" variant="outline">
                  <Plus />
                </Button>
              </form>
            </article>
          );
        })}
      </div>
      <div className="election-submit-row">
        <Button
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
      {view.candidates_confirmed && (
        <div className="election-action">
          <div>
            <strong>Abrir a votação</strong>
            <p>Voto secreto, cargo a cargo. Defina um tempo ou deixe sem limite.</p>
          </div>
          <div className="election-action-row">
            <MinutesInput value={minutes} onChange={setMinutes} optional />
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
                      data: { id: view.id, minutes: Number(minutes) >= 1 ? Number(minutes) : null },
                    }),
                  "Votação aberta. Todos foram avisados.",
                );
              }}
            >
              {busy === "open-voting" ? <Busy>Abrindo…</Busy> : "Abrir votação"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function VotingStep({ view, busy, run, closed }: StepProps & { closed: boolean }) {
  const { data } = useJunta();
  const [choice, setChoice] = useState<Record<string, string[]>>({});
  const votedAll = view.positions.every((p) => view.my_votes.includes(p.id));
  return (
    <>
      <section className="election-panel">
        <div className="election-panel-head">
          <h2>{votedAll ? "Obrigado, o seu voto foi registado" : "O seu voto"}</h2>
          <span className="election-count">
            <EyeOff size={14} /> Voto secreto
          </span>
        </div>
        <p className="election-hint">
          Vote em cada cargo. Depois de confirmar, o voto não pode ser alterado e ninguém sabe em
          quem votou.
        </p>
        <div className="election-cards">
          {view.positions.map((p) => {
            const voted = view.my_votes.includes(p.id);
            const mine = choice[p.id] ?? [];
            const candidates = view.candidates[p.id] ?? [];
            const pick = (cid: string) =>
              setChoice((c) => {
                const list = c[p.id] ?? [];
                if (p.seats === 1) return { ...c, [p.id]: [cid] };
                if (list.includes(cid)) return { ...c, [p.id]: list.filter((x) => x !== cid) };
                return list.length >= p.seats ? c : { ...c, [p.id]: [...list, cid] };
              });
            return (
              <article key={p.id} className={`election-card ${voted ? "voted" : ""}`}>
                <header>
                  <h3>
                    {p.name} <small>{p.seats === 1 ? "escolha 1" : `até ${p.seats}`}</small>
                  </h3>
                  <span className="election-count">
                    <Users size={13} /> {view.voters[p.id] ?? 0}
                  </span>
                </header>
                {voted ? (
                  <p className="election-voted">
                    <CheckCircle2 size={18} /> Voto registado
                  </p>
                ) : (
                  <>
                    <ul className="election-ballot">
                      {candidates.map((c) => {
                        const on = mine.includes(c.id);
                        return (
                          <li key={c.id}>
                            <button
                              type="button"
                              className={on ? "on" : ""}
                              onClick={() => pick(c.id)}
                              disabled={closed}
                              aria-pressed={on}
                            >
                              <span className="election-ballot-mark" aria-hidden="true">
                                {on && <Check size={13} />}
                              </span>
                              {c.name}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <Button
                      className="w-full"
                      disabled={!mine.length || closed || Boolean(busy)}
                      onClick={async () => {
                        const names = candidates
                          .filter((c) => mine.includes(c.id))
                          .map((c) => c.name)
                          .join(", ");
                        if (
                          !(await askConfirm(
                            `Votar em ${names} para ${p.name}? O voto não pode ser alterado.`,
                            { confirmLabel: "Confirmar voto" },
                          ))
                        )
                          return;
                        await run(
                          `vote-${p.id}`,
                          () =>
                            castVote({
                              data: { id: view.id, position_id: p.id, candidate_ids: mine },
                            }),
                          `Voto para ${p.name} registado.`,
                        );
                      }}
                    >
                      {busy === `vote-${p.id}` ? <Busy>Registando…</Busy> : "Votar"}
                    </Button>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </section>
      {data.admin && (
        <AdminBar
          text="Ao encerrar, os resultados ficam guardados e você revela cargo a cargo."
          label="Encerrar votação"
          busy={busy === "close-voting"}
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
        />
      )}
    </>
  );
}

function ResultsStep({ view, busy, run }: StepProps) {
  const { data } = useJunta();
  const allShown = view.positions.every((p) => view.revealed.includes(p.id));
  return (
    <section className="election-panel">
      <div className="election-panel-head">
        <h2>Resultados</h2>
        {data.admin && !allShown && (
          <Button
            size="sm"
            disabled={Boolean(busy)}
            onClick={() =>
              run(
                "reveal-all",
                () =>
                  revealResults({
                    data: { id: view.id, position_ids: view.positions.map((p) => p.id) },
                  }),
                "Resultados revelados a todos.",
              )
            }
          >
            <Eye />
            Revelar todos
          </Button>
        )}
      </div>
      {!allShown && (
        <p className="election-hint">
          {data.admin
            ? "Revele cada cargo quando quiser: o resultado aparece no ecrã de todos."
            : "Os resultados aparecem aqui à medida que forem revelados."}
        </p>
      )}
      <div className="election-cards">
        {view.positions.map((p) => {
          const shown = view.revealed.includes(p.id);
          const rows = view.results[p.id];
          return (
            <article key={p.id} className={`election-card ${shown ? "revealed" : ""}`}>
              <header>
                <h3>
                  {p.name} <small>{seatsLabel(p.seats)}</small>
                </h3>
                {data.admin ? (
                  <RevealButton
                    shown={shown}
                    busy={Boolean(busy)}
                    onClick={() =>
                      run(
                        `reveal-${p.id}`,
                        () => revealResults({ data: { id: view.id, position_ids: [p.id] } }),
                        `Resultado de ${p.name} revelado.`,
                      )
                    }
                  />
                ) : (
                  <span className="election-count">
                    <Users size={13} /> {view.voters[p.id] ?? 0} votaram
                  </span>
                )}
              </header>
              {rows ? (
                <Tally
                  rows={rows.map((r) => ({ name: r.name, count: r.votes }))}
                  unit={["voto", "votos"]}
                  winners={p.seats}
                />
              ) : (
                <p className="election-locked">
                  <Lock size={15} /> Por revelar · {view.voters[p.id] ?? 0}{" "}
                  {(view.voters[p.id] ?? 0) === 1 ? "pessoa votou" : "pessoas votaram"}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
