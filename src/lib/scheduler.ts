import type { Member, Service, Assignment } from "./junta-types";
import { occursOn } from "./recurrence";
export interface Slot {
  service_id: string;
  date: string;
  function_id: string;
  member_id: string | null;
  warning: string | null;
  duties: string[];
}
interface Options {
  month: string;
  members: Member[];
  services: Service[];
  unavailable: { user_id: string; date: string }[];
  history: (Pick<Assignment, "member_id" | "date"> & { duties?: string[] })[];
}
export function generateSchedule({
  month,
  members,
  services,
  unavailable,
  history,
}: Options): Slot[] {
  const active = members.filter((m) => m.active),
    slots: Slot[] = [];
  const counts = new Map<string, number>(),
    last = new Map<string, string>(),
    today = new Map<string, Set<string>>();
  // Times each person served each culto/evento this month: balances cultos with cultos, reuniões with reuniões.
  const perService = new Map<string, number>();
  // How many times each person already carried each duty: used to rotate duties fairly.
  const dutyCounts = new Map<string, number>();
  const dutyKey = (member: string, duty: string) => `${member}|${duty}`;
  for (const a of history)
    if (a.member_id)
      for (const d of a.duties ?? [])
        dutyCounts.set(dutyKey(a.member_id, d), (dutyCounts.get(dutyKey(a.member_id, d)) ?? 0) + 1);
  for (const a of history)
    if (a.member_id) {
      last.set(a.member_id, [last.get(a.member_id) ?? "", a.date].sort().at(-1) ?? "");
      if (a.date.startsWith(month)) {
        counts.set(a.member_id, (counts.get(a.member_id) ?? 0) + 1);
        // Already serving that day (when filling a single culto inside an existing escala).
        const set = today.get(a.date) ?? new Set<string>();
        set.add(a.member_id);
        today.set(a.date, set);
      }
    }
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) throw new Error("Mês inválido");
  for (let day = 1; day <= new Date(year, mon, 0).getDate(); day++) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    const events = services
      .filter((s) => s.active && occursOn(s, date))
      .sort((a, b) => a.time.localeCompare(b.time));
    for (const s of events) {
      const demands = s.demands as Record<string, number>;
      const used = new Set<string>();
      const eligible = (m: Member, f: string, allowDouble: boolean) =>
        m.function_ids.includes(f) &&
        !used.has(m.id) &&
        !unavailable.some((u) => u.user_id === m.user_id && u.date === date) &&
        (m.monthly_limit === null || (counts.get(m.id) ?? 0) < m.monthly_limit) &&
        (allowDouble || !today.get(date)?.has(m.id)) &&
        !(
          m.link_rule === "apart" &&
          m.linked_member_id &&
          today.get(date)?.has(m.linked_member_id)
        ) &&
        !active.some(
          (o) =>
            o.link_rule === "apart" && o.linked_member_id === m.id && today.get(date)?.has(o.id),
        );
      const assign = (m: Member, f: string, warning: string | null) => {
        slots.push({
          service_id: s.id,
          date,
          function_id: f,
          member_id: m.id,
          warning,
          duties: [],
        });
        used.add(m.id);
        counts.set(m.id, (counts.get(m.id) ?? 0) + 1);
        perService.set(`${m.id}|${s.id}`, (perService.get(`${m.id}|${s.id}`) ?? 0) + 1);
        last.set(m.id, date);
        const set = today.get(date) ?? new Set<string>();
        set.add(m.id);
        today.set(date, set);
      };
      // A fixed responsible takes the first slot whenever available; otherwise rotation covers it.
      const fixed = s.fixed_member_id ? active.find((m) => m.id === s.fixed_member_id) : undefined;
      const firstFn = Object.entries(demands).find(([, n]) => n > 0)?.[0];
      if (
        fixed &&
        firstFn &&
        !unavailable.some((u) => u.user_id === fixed.user_id && u.date === date)
      )
        assign(fixed, firstFn, null);
      for (const [fn, quantity] of Object.entries(demands))
        for (let i = 0; i < quantity; i++) {
          if (
            slots.filter((x) => x.date === date && x.service_id === s.id && x.function_id === fn)
              .length >= quantity
          )
            break;
          let chosen: Member | undefined,
            pair: Member | undefined,
            pairFn: string | undefined,
            double = false;
          for (const allow of [false, true]) {
            const candidates = active
              .filter((m) => eligible(m, fn, allow))
              .sort(
                (a, b) =>
                  (perService.get(`${a.id}|${s.id}`) ?? 0) -
                    (perService.get(`${b.id}|${s.id}`) ?? 0) ||
                  (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) ||
                  (last.get(a.id) ?? "").localeCompare(last.get(b.id) ?? "") ||
                  a.id.localeCompare(b.id),
              );
            for (const m of candidates) {
              const linked =
                m.link_rule === "together"
                  ? active.find((o) => o.id === m.linked_member_id)
                  : active.find((o) => o.link_rule === "together" && o.linked_member_id === m.id);
              if (linked && !used.has(linked.id)) {
                const target = Object.entries(demands).find(
                  ([f, q]) =>
                    eligible(linked, f, allow) &&
                    slots.filter(
                      (x) => x.date === date && x.service_id === s.id && x.function_id === f,
                    ).length +
                      (f === fn ? 1 : 0) <
                      q,
                );
                if (!target) continue;
                pair = linked;
                pairFn = target[0];
              } else {
                pair = undefined;
                pairFn = undefined;
              }
              chosen = m;
              double = allow;
              break;
            }
            if (chosen) break;
          }
          if (chosen) {
            assign(chosen, fn, double ? "Dois cultos no mesmo dia: não havia alternativa." : null);
            if (pair && pairFn)
              assign(pair, pairFn, double ? "Vínculo mantido em segundo culto." : null);
          } else
            slots.push({
              service_id: s.id,
              date,
              function_id: fn,
              member_id: null,
              warning: "Vaga não preenchida: nenhum membro atende às regras.",
              duties: [],
            });
        }
      // Hand each required duty to one of the people serving, rotating by who carried it least.
      const team = slots.filter((x) => x.date === date && x.service_id === s.id && x.member_id);
      for (const duty of (s.duties ?? []).filter((d) => !d.optional)) {
        const monthDuties = (member: string) =>
          slots.filter((x) => x.member_id === member).reduce((n, x) => n + x.duties.length, 0);
        const pick = [...team].sort(
          (a, b) =>
            (dutyCounts.get(dutyKey(a.member_id!, duty.id)) ?? 0) -
              (dutyCounts.get(dutyKey(b.member_id!, duty.id)) ?? 0) ||
            a.duties.length - b.duties.length ||
            monthDuties(a.member_id!) - monthDuties(b.member_id!),
        )[0];
        if (!pick) continue;
        pick.duties.push(duty.id);
        dutyCounts.set(
          dutyKey(pick.member_id!, duty.id),
          (dutyCounts.get(dutyKey(pick.member_id!, duty.id)) ?? 0) + 1,
        );
      }
    }
  }
  return slots;
}
export function assignmentWarnings(
  member: Member,
  date: string,
  functionId: string,
  data: {
    assignments: Assignment[];
    availability: { user_id: string; date: string }[];
    assignmentId?: string;
  },
) {
  const others = data.assignments.filter((a) => a.id !== data.assignmentId),
    warnings: string[] = [];
  if (!member.active) warnings.push("Membro inativo");
  if (!member.function_ids.includes(functionId)) warnings.push("Função não habilitada");
  if (data.availability.some((a) => a.user_id === member.user_id && a.date === date))
    warnings.push("Membro indisponível nesta data");
  if (others.some((a) => a.date === date && a.member_id === member.id))
    warnings.push("Já escalado no mesmo dia");
  if (
    member.monthly_limit !== null &&
    others.filter((a) => a.member_id === member.id && a.date.slice(0, 7) === date.slice(0, 7))
      .length >= member.monthly_limit
  )
    warnings.push("Limite mensal atingido");
  if (
    member.link_rule === "apart" &&
    others.some((a) => a.date === date && a.member_id === member.linked_member_id)
  )
    warnings.push("Vínculo impede servir no mesmo dia");
  if (
    member.link_rule === "together" &&
    !others.some((a) => a.date === date && a.member_id === member.linked_member_id)
  )
    warnings.push("Pessoa vinculada não está escalada nesta data");
  return warnings;
}
