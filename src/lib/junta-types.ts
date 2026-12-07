export type Role = "admin" | "member";
export type Priority = "Baixa" | "Média" | "Alta" | "Urgente";
export type MaintenanceStatus = "Aberto" | "Em andamento" | "Concluído";
export type SwapStatus = "Pendente" | "Aguardando aprovação" | "Aprovada" | "Recusada";

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  photo_url: string | null;
  created_at: string;
}
export type MemberLevel = "oficial" | "trainee";
export const levelLabel: Record<MemberLevel, string> = { oficial: "Oficial", trainee: "Trainee" };
export interface Member {
  id: string;
  user_id: string | null;
  name: string;
  /** Optional: needed only to sign in to the app with Google. */
  email: string | null;
  phone: string;
  photo_url: string | null;
  active: boolean;
  /** Oficial (ordained) or Trainee (still in preparation). */
  level: MemberLevel;
  monthly_limit: number | null;
  function_ids: string[];
  linked_member_id: string | null;
  link_rule: "together" | "apart" | null;
  created_at: string;
}
export interface ServiceFunction {
  id: string;
  name: string;
}
/** A responsibility carried by one of the people already serving (e.g. "Oração de Gratidão"). */
export interface Duty {
  id: string;
  name: string;
  /** Optional duties don't happen every time: they are not auto-assigned, the admin marks them. */
  optional: boolean;
}
export interface Service {
  id: string;
  name: string;
  weekday: number | null;
  /** null = every week; 1–4 = that week of the month; 5 = last week of the month. */
  week_of_month: number | null;
  event_date: string | null;
  time: string;
  demands: Record<string, number>;
  duties: Duty[];
  /** Always the same person (e.g. who teaches the Curso de Teologia); null = rotation. */
  fixed_member_id: string | null;
  /** Days this culto does not happen (cancelled just that day), as YYYY-MM-DD. */
  skip_dates: string[];
  active: boolean;
}
export interface Schedule {
  id: string;
  month: string;
  status: "draft" | "published";
  public_enabled: boolean;
  public_token: string;
  created_at: string;
}
export interface Assignment {
  id: string;
  schedule_id: string;
  service_id: string;
  date: string;
  function_id: string;
  member_id: string | null;
  warning: string | null;
  /** Ids of the service duties this person carries in this slot. */
  duties: string[];
}
export interface Unavailability {
  id: string;
  user_id: string;
  date: string;
  reason: string;
}
export interface Asset {
  id: string;
  name: string;
  location: string;
  category: string;
  notes: string;
  photo_url: string | null;
}
export interface Maintenance {
  id: string;
  title: string;
  description: string;
  asset_id: string | null;
  priority: Priority;
  status: MaintenanceStatus;
  owner_id: string;
  responsible_id: string | null;
  due_date: string | null;
  before_photos: string[];
  after_photos: string[];
  cost: number | null;
  recurrence_months: number | null;
  created_at: string;
  completed_at: string | null;
}
export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
}
export interface SwapRequest {
  id: string;
  assignment_id: string;
  requester_id: string;
  volunteer_id: string | null;
  reason: string;
  status: SwapStatus;
  created_at: string;
}

export type PageName = "inicio" | "escalas" | "manutencoes" | "membros" | "cultos" | "perfil";
/** A family the Junta wants to visit. */
export interface Family {
  id: string;
  name: string;
  address: string;
  phone: string;
  notes: string;
  created_at: string;
}
/** pending: week and diáconos chosen; scheduled: they set the day; done: it happened. */
export type VisitStatus = "pending" | "scheduled" | "done";
export interface Visit {
  id: string;
  family_id: string;
  /** Monday of the week the visit should happen (YYYY-MM-DD). */
  week_start: string;
  member_ids: string[];
  status: VisitStatus;
  date: string | null;
  time: string | null;
  notes: string;
  created_at: string;
}
export const visitStatusLabel: Record<VisitStatus, string> = {
  pending: "Pendente",
  scheduled: "Agendada",
  done: "Realizada",
};

/** Monday of the week that holds `date`. */
export function weekStart(date: string) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localDate(d);
}
/** "14–20 de dezembro" or "28 de dezembro – 3 de janeiro". */
export function weekLabel(start: string) {
  const end = addDays(start, 6);
  const month = (d: string) => dateLabel(d, { month: "long" });
  return month(start) === month(end)
    ? `${Number(start.slice(8))}–${Number(end.slice(8))} de ${month(end)}`
    : `${Number(start.slice(8))} de ${month(start)} – ${Number(end.slice(8))} de ${month(end)}`;
}

export interface JuntaData {
  userId: string;
  admin: boolean;
  demo: boolean;
  profile: Profile;
  members: Member[];
  functions: ServiceFunction[];
  services: Service[];
  schedules: Schedule[];
  assignments: Assignment[];
  availability: Unavailability[];
  maintenance: Maintenance[];
  assets: Asset[];
  notifications: Notification[];
  swaps: SwapRequest[];
  families: Family[];
  visits: Visit[];
}
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  photo_url: string | null;
  role: Role;
}

export function dateLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", options);
}
export function monthLabel(month: string) {
  return dateLabel(`${month}-01`, { month: "long", year: "numeric" });
}
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y ?? 2026, (m ?? 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** The member record of the signed-in user: linked by account, or matched by the login e-mail. */
export function findMe(
  data: Pick<JuntaData, "members" | "userId" | "profile">,
): Member | undefined {
  const email = data.profile.email?.toLowerCase();
  return (
    data.members.find((m) => m.user_id === data.userId) ??
    data.members.find((m) => Boolean(email) && m.email?.toLowerCase() === email)
  );
}

/** Scheduled (or done) visits on a date in the given month, for the Escalas agenda. */
export function monthVisits(visits: Visit[], month: string) {
  return visits
    .filter((v) => v.status !== "pending" && v.date?.startsWith(month))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}
