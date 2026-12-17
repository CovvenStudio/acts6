import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth, assertAdmin } from "./auth-middleware";
import { notify } from "./junta.functions";
import type { Collections } from "@/server/db";
import type { Election, ElectionCandidate, ElectionView } from "./junta-types";

// Eleições: cargos → indicações (with a time limit) → the admin confirms the candidates →
// secret vote, cargo by cargo → the admin reveals the results, one cargo or all.
// Every function works inside the session's church (requireAuth scopes the collections).

const newId = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const uuid = z.string().uuid();
/** A few seconds of tolerance at the end of a session, for slow connections. */
const GRACE_MS = 5_000;

/** Names are grouped without case, accents or extra spaces ("joão  silva" = "João Silva"). */
const nameKey = (name: string) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const cleanName = (name: string) => name.replace(/\s+/g, " ").trim();

type Stored = Omit<Election, "id"> & { _id: string };
const electionOut = ({ _id, ...e }: Stored & { church_id?: string }): Election => {
  const { church_id: _church, ...rest } = e;
  // Saved before the indicações had their own reveal.
  return { ...rest, nominations_revealed: rest.nominations_revealed ?? [], id: _id };
};

async function load(db: Collections, id: string) {
  const e = await db.elections.findOne({ _id: id });
  if (!e) throw new Error("Eleição não encontrada.");
  return e;
}
function open(e: { ends_at: string | null }) {
  return !e.ends_at || Date.now() <= Date.parse(e.ends_at) + GRACE_MS;
}

/** Everyone in the church who can sign in: members with an account and the admins. */
async function churchUserIds(db: Collections) {
  const [members, admins] = await Promise.all([
    db.members
      .find({ active: true, user_id: { $ne: null } }, { projection: { user_id: 1 } })
      .toArray(),
    db.memberships.find({ role: "admin" }).toArray(),
  ]);
  const adminUsers = await db.users
    .find({ email: { $in: admins.map((a) => a.email) } }, { projection: { _id: 1 } })
    .toArray();
  return [
    ...members.flatMap((m) => (m.user_id ? [m.user_id] : [])),
    ...adminUsers.map((u) => u._id),
  ];
}

// ---- Reading ----
export const listElections = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }): Promise<Election[]> => {
    const list = await context.db.elections.find().sort({ created_at: -1 }).toArray();
    return list.map(electionOut);
  });

/**
 * One election, in one of three views:
 * - "vote": what everyone sees, admins included (only what was revealed), with their own ballot;
 * - "control": the admins' panel, with everything before it is revealed;
 * - "screen": the apuração on the projector: only what was revealed, nothing personal.
 * Admins see the hidden data only in "control", so sharing any other screen is safe.
 */
export const getElection = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, mode: z.enum(["vote", "control", "screen"]).default("vote") }))
  .handler(async ({ data, context }): Promise<ElectionView> => {
    const { db, user } = context;
    const control = data.mode === "control";
    if (control) assertAdmin(context);
    const e = await load(db, data.id);
    const shownNominations = new Set(
      control ? e.positions.map((p) => p.id) : (e.nominations_revealed ?? []),
    );
    const shownResults = control ? e.positions.map((p) => p.id) : e.revealed;
    const [mine, ballots, nominators] = await Promise.all([
      db.electionNominations.find({ election_id: e._id, user_id: user._id }).toArray(),
      db.electionBallots
        .find({ election_id: e._id }, { projection: { user_id: 1, position_id: 1 } })
        .toArray(),
      db.electionNominations.distinct("user_id", { election_id: e._id }),
    ]);
    const voters: Record<string, number> = {};
    for (const b of ballots) voters[b.position_id] = (voters[b.position_id] ?? 0) + 1;

    // Indicações: after the session, to the admins (to choose the candidates) and, position by
    // position, to everyone once the admin reveals it.
    let nominationResults: ElectionView["nomination_results"] = null;
    if (e.phase !== "draft" && e.phase !== "nominating") {
      const [all, people] = await Promise.all([
        db.electionNominations.find({ election_id: e._id }).toArray(),
        db.members.find({}, { projection: { name: 1 } }).toArray(),
      ]);
      // A name that matches a member is shown as written in Membros.
      const official = new Map(people.map((m) => [nameKey(m.name), m.name]));
      // Otherwise the spelling most people used; on a tie, the one with capitals and accents.
      const care = (n: string) =>
        (n !== n.toLowerCase() ? 2 : 0) + (n.normalize("NFD").length > n.length ? 1 : 0);
      nominationResults = {};
      for (const p of e.positions.filter((x) => shownNominations.has(x.id))) {
        const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
        for (const n of all.filter((x) => x.position_id === p.id))
          for (const name of n.names) {
            const key = nameKey(name);
            const g = groups.get(key) ?? { count: 0, spellings: new Map() };
            g.count++;
            g.spellings.set(name, (g.spellings.get(name) ?? 0) + 1);
            groups.set(key, g);
          }
        nominationResults[p.id] = [...groups.entries()]
          .map(([key, g]) => ({
            name:
              official.get(key) ??
              [...g.spellings.entries()].sort(
                (a, b) => b[1] - a[1] || care(b[0]) - care(a[0]),
              )[0]?.[0] ??
              "",
            count: g.count,
          }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      }
    }

    // Votes: only of the positions the admin revealed (all of them in the panel).
    const results: ElectionView["results"] = {};
    const blank: ElectionView["blank"] = {};
    if (e.phase === "voting_closed" && shownResults.length) {
      const votes = await db.electionVotes
        .find({ election_id: e._id, position_id: { $in: shownResults } })
        .toArray();
      for (const pid of shownResults) {
        blank[pid] = votes.filter((v) => v.position_id === pid && v.candidate_id === null).length;
        results[pid] = (e.candidates[pid] ?? [])
          .map((c) => ({
            candidate_id: c.id,
            name: c.name,
            votes: votes.filter((v) => v.position_id === pid && v.candidate_id === c.id).length,
          }))
          .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
      }
    }

    return {
      ...electionOut(e),
      now: nowIso(),
      my_nominations:
        data.mode === "screen" ? {} : Object.fromEntries(mine.map((n) => [n.position_id, n.names])),
      my_votes:
        data.mode === "screen"
          ? []
          : ballots.filter((b) => b.user_id === user._id).map((b) => b.position_id),
      nominators: nominators.length,
      voters,
      nomination_results: nominationResults,
      results,
      blank,
    };
  });

// ---- Admin: preparing ----
const positionSchema = z.object({
  id: uuid,
  name: z.string().trim().min(2, "Escreva o nome do cargo.").max(60),
  seats: z.number().int().min(1).max(20),
});

export const saveElection = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid.optional(),
      title: z.string().trim().min(3, "Escreva o nome da eleição.").max(100),
      positions: z.array(positionSchema).min(1, "Acrescente pelo menos um cargo.").max(30),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    if (data.id) {
      const e = await load(db, data.id);
      if (e.phase !== "draft") throw new Error("Os cargos só mudam antes de abrir as indicações.");
      await db.elections.updateOne(
        { _id: data.id },
        { $set: { title: data.title, positions: data.positions } },
      );
      return data.id;
    }
    const id = newId();
    await db.elections.insertOne({
      _id: id,
      title: data.title,
      positions: data.positions,
      phase: "draft",
      ends_at: null,
      candidates: {},
      candidates_confirmed: false,
      nominations_revealed: [],
      revealed: [],
      created_at: nowIso(),
    });
    return id;
  });

export const deleteElection = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    await Promise.all([
      db.elections.deleteOne({ _id: data.id }),
      db.electionNominations.deleteMany({ election_id: data.id }),
      db.electionBallots.deleteMany({ election_id: data.id }),
      db.electionVotes.deleteMany({ election_id: data.id }),
    ]);
    return true;
  });

// ---- Indicações ----
export const openNominations = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, minutes: z.number().int().min(1).max(180) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const e = await load(db, data.id);
    if (e.phase !== "draft") throw new Error("As indicações já foram abertas.");
    await db.elections.updateOne(
      { _id: e._id },
      {
        $set: {
          phase: "nominating",
          ends_at: new Date(Date.now() + data.minutes * 60_000).toISOString(),
        },
      },
    );
    await notify(
      db,
      await churchUserIds(db),
      `Indicações abertas: ${e.title}`,
      `Tem ${data.minutes} min para indicar os nomes de cada cargo.`,
      `/eleicoes?eleicao=${e._id}`,
    );
    return true;
  });

/** This person's names for each position; replaces what they sent before. */
export const saveNominations = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid,
      nominations: z.record(uuid, z.array(z.string().max(80)).max(20)),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const e = await load(db, data.id);
    if (e.phase !== "nominating" || !open(e)) throw new Error("O tempo das indicações terminou.");
    for (const p of e.positions) {
      const given = data.nominations[p.id];
      if (!given) continue;
      const seen = new Set<string>();
      const names = given
        .map(cleanName)
        .filter((n) => n.length >= 2 && !seen.has(nameKey(n)) && seen.add(nameKey(n)))
        .slice(0, p.seats);
      const where = { election_id: e._id, user_id: user._id, position_id: p.id };
      if (!names.length) await db.electionNominations.deleteOne(where);
      else
        await db.electionNominations.updateOne(
          where,
          { $set: { names }, $setOnInsert: { _id: newId() } },
          { upsert: true },
        );
    }
    return true;
  });

export const closeNominations = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const r = await context.db.elections.updateOne(
      { _id: data.id, phase: "nominating" },
      { $set: { phase: "nominations_closed", ends_at: null } },
    );
    if (!r.matchedCount) throw new Error("As indicações não estão abertas.");
    return true;
  });

// ---- Candidatos ----
export const setCandidates = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(
    z.object({
      id: uuid,
      candidates: z.record(
        uuid,
        z.array(z.object({ id: uuid.optional(), name: z.string().max(80) })).max(40),
      ),
    }),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const e = await load(db, data.id);
    if (e.phase !== "nominations_closed")
      throw new Error("Os candidatos escolhem-se depois de encerrar as indicações.");
    const candidates: Record<string, ElectionCandidate[]> = {};
    for (const p of e.positions) {
      const seen = new Set<string>();
      const list = (data.candidates[p.id] ?? [])
        .map((c) => ({ id: c.id ?? newId(), name: cleanName(c.name) }))
        .filter(
          (c) => c.name.length >= 2 && !seen.has(nameKey(c.name)) && seen.add(nameKey(c.name)),
        );
      if (!list.length) throw new Error(`Escolha pelo menos um candidato para ${p.name}.`);
      candidates[p.id] = list;
    }
    await db.elections.updateOne(
      { _id: e._id },
      { $set: { candidates, candidates_confirmed: true } },
    );
    return true;
  });

// ---- Votação ----
export const openVoting = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, minutes: z.number().int().min(1).max(240).nullable() }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const e = await load(db, data.id);
    if (e.phase !== "nominations_closed" || !e.candidates_confirmed)
      throw new Error("Confirme os candidatos antes de abrir a votação.");
    await db.elections.updateOne(
      { _id: e._id },
      {
        $set: {
          phase: "voting",
          ends_at: data.minutes ? new Date(Date.now() + data.minutes * 60_000).toISOString() : null,
        },
      },
    );
    await notify(
      db,
      await churchUserIds(db),
      `Votação aberta: ${e.title}`,
      "Vote em cada cargo. O voto é secreto.",
      `/eleicoes?eleicao=${e._id}`,
    );
    return true;
  });

/** A secret vote for one position: the ballot (who voted) and the vote (for whom) are kept apart. */
export const castVote = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, position_id: uuid, candidate_ids: z.array(uuid).max(20) }))
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const e = await load(db, data.id);
    if (e.phase !== "voting" || !open(e)) throw new Error("A votação está encerrada.");
    const position = e.positions.find((p) => p.id === data.position_id);
    if (!position) throw new Error("Cargo não encontrado.");
    const ids = [...new Set(data.candidate_ids)];
    const valid = new Set((e.candidates[position.id] ?? []).map((c) => c.id));
    if (ids.some((c) => !valid.has(c))) throw new Error("Candidato inválido.");
    if (ids.length > position.seats)
      throw new Error(`Escolha no máximo ${position.seats} para ${position.name}.`);
    // The unique index refuses a second ballot for the same position.
    const first = await db.electionBallots
      .insertOne({ _id: newId(), election_id: e._id, user_id: user._id, position_id: position.id })
      .then(() => true)
      .catch(() => false);
    if (!first) throw new Error("Você já votou para este cargo.");
    // No one chosen: a blank vote (em branco), counted apart from the candidates.
    await db.electionVotes.insertMany(
      (ids.length ? ids : [null]).map((candidate_id) => ({
        _id: newId(),
        election_id: e._id,
        position_id: position.id,
        candidate_id,
      })),
    );
    return true;
  });

export const closeVoting = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const r = await context.db.elections.updateOne(
      { _id: data.id, phase: "voting" },
      { $set: { phase: "voting_closed", ends_at: null } },
    );
    if (!r.matchedCount) throw new Error("A votação não está aberta.");
    return true;
  });

/** Shows the indicações of some positions (or all) to everyone. */
export const revealNominations = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, position_ids: z.array(uuid).min(1) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const e = await load(db, data.id);
    if (e.phase === "draft" || e.phase === "nominating")
      throw new Error("Encerre as indicações antes de revelar.");
    const known = new Set(e.positions.map((p) => p.id));
    await db.elections.updateOne(
      { _id: e._id },
      {
        $addToSet: {
          nominations_revealed: { $each: data.position_ids.filter((p) => known.has(p)) },
        },
      },
    );
    return true;
  });

/** Shows the result of some positions (or all) to everyone. */
export const revealResults = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator(z.object({ id: uuid, position_ids: z.array(uuid).min(1) }))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { db } = context;
    const e = await load(db, data.id);
    if (e.phase !== "voting_closed") throw new Error("Encerre a votação antes de revelar.");
    const known = new Set(e.positions.map((p) => p.id));
    await db.elections.updateOne(
      { _id: e._id },
      { $addToSet: { revealed: { $each: data.position_ids.filter((p) => known.has(p)) } } },
    );
    return true;
  });
