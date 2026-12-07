import type { Service } from "./junta-types";

export const weekdayNames = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];
export const weekOptions = [
  { value: 1, label: "1ª semana" },
  { value: 2, label: "2ª semana" },
  { value: 3, label: "3ª semana" },
  { value: 4, label: "4ª semana" },
  { value: 5, label: "Última semana" },
];

type When = Pick<Service, "weekday" | "event_date"> & {
  week_of_month?: number | null;
  skip_dates?: string[];
};

/** Whether a service happens on a given date (YYYY-MM-DD). */
export function occursOn(s: When, date: string): boolean {
  if (s.skip_dates?.includes(date)) return false;
  if (s.event_date) return s.event_date === date;
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12);
  if (s.weekday !== dt.getDay()) return false;
  const week = s.week_of_month ?? null;
  if (week === null) return true;
  const day = dt.getDate();
  if (week === 5) return day + 7 > new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  return Math.ceil(day / 7) === week;
}

export type Frequency = "weekly" | "monthly" | "once";
export const frequencyOf = (s: When): Frequency =>
  s.event_date ? "once" : (s.week_of_month ?? null) === null ? "weekly" : "monthly";

/** "Todo domingo", "1º sábado do mês", "Último sábado do mês", "Sábado, 14 de março". */
export function recurrenceLabel(s: When): string {
  if (s.event_date)
    return new Date(`${s.event_date}T12:00:00`).toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  const day = weekdayNames[s.weekday ?? 0] ?? "";
  const week = s.week_of_month ?? null;
  if (week === null) return `${s.weekday === 0 || s.weekday === 6 ? "Todo" : "Toda"} ${day}`;
  const name = day.replace("-feira", "");
  const masculine = s.weekday === 0 || s.weekday === 6;
  const ordinal =
    week === 5 ? (masculine ? "Último" : "Última") : `${week}${masculine ? "º" : "ª"}`;
  return `${ordinal} ${name} do mês`;
}

/** Next date (YYYY-MM-DD) on or after `from` when the service happens, looking ahead `days`. */
export function nextOccurrence(s: When, from: string, days = 70): string | null {
  const [y, m, d] = from.split("-").map(Number);
  for (let i = 0; i < days; i++) {
    const dt = new Date(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + i, 12);
    const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    if (occursOn(s, date)) return date;
  }
  return null;
}
