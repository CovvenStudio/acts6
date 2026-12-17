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
  /** Every edit after the ticket was opened: when, by whom and what changed. */
  history?: TicketEdit[];
  /** Conversation about the ticket; mentions notify those members. */
  comments?: TicketComment[];
}
export interface TicketComment {
  id: string;
  at: string;
  by: string;
  by_user_id: string;
  text: string;
  /** Member ids mentioned with @ in the text. */
  mentions: string[];
  edited_at?: string;
}
/** Link that opens a ticket's details (used by notifications). */
export const ticketUrl = (id: string) => `/manutencoes?chamado=${id}`;
export interface TicketEdit {
  at: string;
  by: string;
  changes: { field: string; from: string; to: string }[];
}
/** The fields an edit can change. */
export type TicketFields = Pick<
  Maintenance,
  | "title"
  | "description"
  | "asset_id"
  | "priority"
  | "status"
  | "responsible_id"
  | "due_date"
  | "recurrence_months"
  | "cost"
>;

/**
 * What an edit changed, in words, with names instead of ids. `names` resolves
 * asset and member ids.
 */
export function ticketChanges(
  before: TicketFields,
  after: TicketFields,
  names: (kind: "asset" | "member", id: string) => string | undefined,
) {
  const day = (d: string | null) => (d ? d.split("-").reverse().join("/") : "Sem prazo");
  const money = (n: number | null) => (n === null ? "—" : `R$ ${n.toFixed(2).replace(".", ",")}`);
  const every = (n: number | null) =>
    n ? `A cada ${n} ${n === 1 ? "mês" : "meses"}` : "Não repete";
  const fields: [string, (t: TicketFields) => string][] = [
    ["Título", (t) => t.title],
    ["Descrição", (t) => t.description || "—"],
    ["Item", (t) => (t.asset_id ? (names("asset", t.asset_id) ?? "Item removido") : "Sem item")],
    ["Situação", (t) => t.status],
    ["Prioridade", (t) => t.priority],
    [
      "Responsável",
      (t) =>
        t.responsible_id ? (names("member", t.responsible_id) ?? "Membro removido") : "Ninguém",
    ],
    ["Prazo", (t) => day(t.due_date)],
    ["Repetição", (t) => every(t.recurrence_months)],
    ["Custo", (t) => money(t.cost)],
  ];
  return fields
    .map(([field, show]) => ({ field, from: show(before), to: show(after) }))
    .filter((c) => c.from !== c.to);
}
export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
  /** Page the notification is about (e.g. a ticket); older ones have none. */
  url?: string;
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
  /** Who lives in the house, one name per entry ("Maria (mãe)"). */
  members: string[];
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
  /** The diácono who brings the devotional (one of member_ids; null on old visits). */
  devotional_id: string | null;
  status: VisitStatus;
  date: string | null;
  time: string | null;
  notes: string;
  created_at: string;
}
export const visitStatusLabel: Record<VisitStatus, string> = {
  pending: "A confirmar",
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
/** Sunday of the week that holds `date` (the Visitação grid runs Sunday to Saturday). */
export function sundayOf(date: string) {
  return addDays(date, -new Date(`${date}T12:00:00`).getDay());
}
/** The Sunday–Saturday week of a visit, from its stored week start (a Monday). */
export function visitWeekLabel(weekStart: string) {
  return weekLabel(sundayOf(weekStart));
}
/** "14–20 de dezembro" or "28 de dezembro – 3 de janeiro". */
export function weekLabel(start: string) {
  const end = addDays(start, 6);
  const month = (d: string) => dateLabel(d, { month: "long" });
  return month(start) === month(end)
    ? `${Number(start.slice(8))}–${Number(end.slice(8))} de ${month(end)}`
    : `${Number(start.slice(8))} de ${month(start)} – ${Number(end.slice(8))} de ${month(end)}`;
}

// ---- Assistências ----
/** A food we ask for as a donation: "Arroz", in "kg". */
export interface Food {
  id: string;
  name: string;
  unit: string;
  /** A line icon chosen for the food (lucide name); empty = guessed from the name. */
  icon?: string;
  /** Its category (a built-in kind or a FoodCategory id); empty = guessed from the icon. */
  category?: string;
  created_at: string;
}
/** A category of food the Junta created, beside the built-in ones. */
export interface FoodCategory {
  id: string;
  name: string;
  created_at: string;
}

/** Line icons for foods (lucide names), grouped by the colour of their tile. */
export const foodIconGroups = {
  grain: ["Wheat", "CookingPot", "Croissant", "Cookie", "Cake"],
  protein: ["Fish", "Beef", "Drumstick", "Ham", "Egg", "Bean", "Nut"],
  drink: ["Milk", "Coffee", "CupSoda", "GlassWater"],
  produce: ["Apple", "Carrot", "Banana", "Citrus", "LeafyGreen", "Salad", "Cherry", "Grape"],
  pantry: ["Amphora", "Candy", "Soup", "Container", "Package", "ShoppingBasket"],
  care: ["Baby", "SprayCan", "ShowerHead", "Toilet"],
} as const;
/** Tile colours by kind (also used to draw the PNG). */
export const foodTileColors: Record<keyof typeof foodIconGroups, { bg: string; fg: string }> = {
  grain: { bg: "#fbf1dc", fg: "#9a6b12" },
  protein: { bg: "#fbe7e4", fg: "#a2413a" },
  drink: { bg: "#e3eefb", fg: "#2f5f9e" },
  produce: { bg: "#e3f3e6", fg: "#2e7a45" },
  pantry: { bg: "#f8ead9", fg: "#9b5a1c" },
  care: { bg: "#efe8fa", fg: "#6a4aa8" },
};

export type FoodIconName = (typeof foodIconGroups)[keyof typeof foodIconGroups][number];
export const foodIconChoices = Object.values(foodIconGroups).flat() as FoodIconName[];
export type FoodGroup = keyof typeof foodIconGroups;
/** How the donation list names each kind, in the order it shows them. */
export const foodGroupLabels: [FoodGroup, string][] = [
  ["grain", "Cereais, massas e pão"],
  ["protein", "Peixe, carne e leguminosas"],
  ["pantry", "Mercearia"],
  ["drink", "Leite e bebidas"],
  ["produce", "Frutas e legumes"],
  ["care", "Higiene e bebé"],
];
/** Every category, the built-in ones first, then those the Junta created. */
export function foodCategories(data: Pick<JuntaData, "food_categories">): FoodCategory[] {
  return [
    ...foodGroupLabels.map(([id, name]) => ({ id, name, created_at: "" })),
    ...data.food_categories,
  ];
}
export function isBuiltInCategory(id: string) {
  return foodGroupLabels.some(([g]) => g === id);
}
/** The food's category id: the one chosen, or the kind of its icon. */
export function foodCategoryOf(
  food: Pick<Food, "name" | "icon" | "category">,
  categories: FoodCategory[],
) {
  if (food.category && categories.some((c) => c.id === food.category)) return food.category;
  return foodIconGroup(foodIcon(food));
}
/** The donation list split by category (it comes sorted by category), for long lists. */
export function donationGroups(items: DonationItem[]) {
  const groups: { group: string; label: string; items: DonationItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last?.label === item.category) last.items.push(item);
    else groups.push({ group: item.category, label: item.category, items: [item] });
  }
  return groups;
}
export function foodIconGroup(icon: FoodIconName) {
  return (Object.keys(foodIconGroups) as (keyof typeof foodIconGroups)[]).find((g) =>
    (foodIconGroups[g] as readonly string[]).includes(icon),
  )!;
}

/** Icon guessed from a food's name, first match wins. */
const foodIconGuesses: [RegExp, FoodIconName][] = [
  [/arroz|farinha|trigo|cerea|aveia|flocos|granola/, "Wheat"],
  [/massa|esparguete|macarr|spaghetti|lasanha/, "CookingPot"],
  [/feij|gr[aã]o|lentilh|ervilh/, "Bean"],
  [/atum|sardinh|peixe|bacalhau|cavala/, "Fish"],
  [/azeite|[oó]leo|vinagre|mel\b|compota/, "Amphora"],
  [/beb[eé]|papa|fralda/, "Baby"],
  [/leite|iogurte/, "Milk"],
  [/a[cç][uú]car|chocolate|cacau|doce/, "Candy"],
  [/bolach|biscoit/, "Cookie"],
  [/caf[eé]|ch[aá](\s|$)/, "Coffee"],
  [/ovo/, "Egg"],
  [/batata|cebola|alho|cenoura|legume/, "Carrot"],
  [/tomate|polpa|sopa|caldo/, "Soup"],
  [/banana/, "Banana"],
  [/laranja|lim[aã]o|tangerina/, "Citrus"],
  [/fruta|ma[cç][aã]|p[eê]ra/, "Apple"],
  [/alface|couve|espinafre|salada/, "LeafyGreen"],
  [/p[aã]o|tosta/, "Croissant"],
  [/fiambre|presunto|chouri|salsich|queijo/, "Ham"],
  [/frango|galinha|peru/, "Drumstick"],
  [/carne/, "Beef"],
  [/noz|nozes|am[eê]ndoa|amendo/, "Nut"],
  [/sumo|n[eé]ctar|refrigerante/, "CupSoda"],
  [/[aá]gua/, "GlassWater"],
  [/papel/, "Toilet"],
  [/sabonete|sab[aã]o|champ|gel de banho/, "ShowerHead"],
  [/detergente|lix[ií]via|limpeza/, "SprayCan"],
  [/lata|conserva|enlatad/, "Container"],
];
/** The food's own icon, or one guessed from its name. */
export function foodIcon(food: Pick<Food, "name" | "icon">): FoodIconName {
  if (food.icon && (foodIconChoices as string[]).includes(food.icon))
    return food.icon as FoodIconName;
  const name = food.name.toLowerCase();
  return foodIconGuesses.find(([re]) => re.test(name))?.[1] ?? "Package";
}
export interface BasketItem {
  food_id: string;
  quantity: number;
}
/** What goes in one kind of basket ("Cabaz pequeno": 2 kg arroz, 1 L azeite...). */
export interface BasketType {
  id: string;
  name: string;
  description: string;
  items: BasketItem[];
  created_at: string;
}
/** One basket for a family: its type, the month it is for, and how much of each food is in it. */
export interface Basket {
  id: string;
  family_id: string;
  type_id: string | null;
  month: string;
  filled: Record<string, number>;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}
/** Stock movement of one food: "in" = received (donation, purchase); "adjust" = a count correction. */
export interface FoodMove {
  id: string;
  food_id: string;
  /** Positive adds to the stock, negative takes from it. */
  quantity: number;
  kind: "in" | "adjust";
  note: string;
  date: string;
  by: string;
  created_at: string;
}
export const foodUnits = ["kg", "g", "L", "un", "pacote", "lata", "caixa"] as const;

/**
 * What is on the shelf now, per food: everything received minus everything already put in
 * a basket (a basket takes food from the stock as it is filled).
 */
export function foodStock(data: Pick<JuntaData, "food_moves" | "baskets">) {
  const stock = new Map<string, number>();
  const add = (id: string, n: number) => stock.set(id, round((stock.get(id) ?? 0) + n));
  for (const m of data.food_moves) add(m.food_id, m.quantity);
  for (const b of data.baskets) for (const [id, n] of Object.entries(b.filled)) add(id, -n);
  return stock;
}
const round = (n: number) => Math.round(n * 1000) / 1000;
/** Units still missing per food, over the month's baskets not yet delivered. */
const unitPlural: Record<string, string> = { pacote: "pacotes", lata: "latas", caixa: "caixas" };
/** "2 latas", "1,5 kg". */
export function foodAmount(n: number, unit: string) {
  const number = n.toLocaleString("pt-PT", { maximumFractionDigits: 2 });
  return `${number} ${Math.abs(n) > 1 ? (unitPlural[unit] ?? unit) : unit}`;
}

/** A food the Junta asks people to donate: how much is missing, or null if only out of stock. */
export interface DonationItem {
  name: string;
  unit: string;
  icon: FoodIconName;
  /** The name of its category, to group the list. */
  category: string;
  missing: number | null;
}
/** What people can donate: what the month's baskets still need beyond the stock, then
 *  every food that is out of stock. */
export function donationList(
  data: Pick<JuntaData, "foods" | "basket_types" | "baskets" | "food_moves" | "food_categories">,
  month: string,
): DonationItem[] {
  const stock = foodStock(data);
  const need = missingFood(data, month);
  const categories = foodCategories(data);
  const order = new Map(categories.map((c, i) => [c.id, i]));
  const rank = new Map<string, number>();
  const list = data.foods.flatMap((f): DonationItem[] => {
    const have = Math.max(0, stock.get(f.id) ?? 0);
    const gap = round((need.get(f.id) ?? 0) - have);
    const category = foodCategoryOf(f, categories);
    const label = categories.find((c) => c.id === category)?.name ?? "Outros";
    rank.set(label, order.get(category) ?? 99);
    const item = { name: f.name, unit: f.unit, icon: foodIcon(f), category: label };
    if (gap > 0) return [{ ...item, missing: gap }];
    // Nothing on the shelf: ask for it even before any basket is made.
    if (have <= 0) return [{ ...item, missing: null }];
    return [];
  });
  return list.sort(
    (a, b) =>
      (rank.get(a.category) ?? 99) - (rank.get(b.category) ?? 99) ||
      Number(b.missing !== null) - Number(a.missing !== null) ||
      a.name.localeCompare(b.name),
  );
}
/** What a public donation link shows. */
export interface PublicDonations {
  month: string;
  items: DonationItem[];
}

export function missingFood(data: Pick<JuntaData, "basket_types" | "baskets">, month: string) {
  const missing = new Map<string, number>();
  for (const b of data.baskets) {
    if (b.month !== month || b.delivered_at) continue;
    const type = data.basket_types.find((t) => t.id === b.type_id);
    if (!type) continue;
    for (const item of type.items) {
      const gap = Math.max(0, item.quantity - (b.filled[item.food_id] ?? 0));
      if (gap) missing.set(item.food_id, round((missing.get(item.food_id) ?? 0) + gap));
    }
  }
  return missing;
}

// ---- Ministérios ----
/** A ministry with a weekly roster: "Estacionamento", 3 people every Sunday. */
export interface Ministry {
  id: string;
  name: string;
  description: string;
  /** People per day (when there are no named roles). */
  slots: number;
  /** Named roles, one slot each ("Holyrics", "Transmissão"); empty for plain slots. */
  roles: string[];
  /** 0 = Sunday ... 6 = Saturday; null = any day, agreed case by case. */
  weekday: number | null;
  created_at: string;
}
/** Someone who serves in one or more ministries (not necessarily an app user). */
export interface Volunteer {
  id: string;
  name: string;
  phone: string;
  ministry_ids: string[];
  active: boolean;
  notes: string;
  created_at: string;
}
/** Who serves in a ministry on a date; a slot may hold a pair ("Denise/Ana Raquel"). */
export interface Roster {
  id: string;
  ministry_id: string;
  /** The day served; for "qualquer dia" ministries, the first day of the week. */
  date: string;
  slots: string[][];
  /** "Qualquer dia" ministries: the day the team agreed on, within that week. */
  confirmed_date?: string | null;
  updated_at: string;
}
/**
 * Ministries shown together ("Estacionamento + Recepção"). The id is the
 * secret of its public link; "ministry" views are the link of one ministry.
 */
export interface RosterView {
  id: string;
  name: string;
  ministry_ids: string[];
  /** "escala": the main monthly escala of the Junta (no ministries). */
  kind: "custom" | "ministry" | "escala";
  created_at: string;
}
/** A published month of the main escala as a public link shows it: names only, no contacts. */
export type PublicEscala = Pick<
  JuntaData,
  "members" | "functions" | "services" | "schedules" | "assignments"
>;
export type EscalaView = "list" | "events" | "calendar";
/** The view's name in a public link (?vista=…). */
export const vistaParam = {
  list: "lista",
  events: "eventos",
  calendar: "calendario",
} as const satisfies Record<EscalaView, string>;
/** What a public roster link shows: names only, nothing else about people. */
export interface PublicRoster {
  name: string;
  month: string;
  ministries: Ministry[];
  rosters: Roster[];
  volunteers: { id: string; name: string }[];
  /** Set for the main escala link; null when that month is not published yet. */
  escala?: PublicEscala | null;
}
export const weekdayNames = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

/** Every date of the month that falls on the weekday. */
export function datesOn(month: string, weekday: number) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y ?? 2026, m ?? 1, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= days; d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    if (new Date(`${date}T12:00:00`).getDay() === weekday) out.push(date);
  }
  return out;
}
/** The weeks of a month (Sunday to Saturday), cut at the month's edges. */
export function weeksOf(month: string) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y ?? 2026, m ?? 1, 0).getDate();
  const weeks: { start: string; end: string }[] = [];
  for (let d = 1; d <= days; d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    if (d === 1 || new Date(`${date}T12:00:00`).getDay() === 0)
      weeks.push({ start: date, end: date });
    else weeks[weeks.length - 1]!.end = date;
  }
  return weeks;
}
/** "6–12 dez": a roster week, cut at the month's edges. */
export function rosterWeekLabel(start: string) {
  const week = weeksOf(start.slice(0, 7)).find((w) => w.start === start);
  const end = week?.end ?? start;
  const month = dateLabel(start, { month: "short" }).replace(".", "");
  return start === end
    ? `${Number(start.slice(8))} ${month}`
    : `${Number(start.slice(8))}–${Number(end.slice(8))} ${month}`;
}
/** The days of the week that starts at `start`, within its month. */
export function weekDays(start: string) {
  const week = weeksOf(start.slice(0, 7)).find((w) => w.start === start);
  const out: string[] = [];
  for (let d = Number(start.slice(8)); d <= Number((week?.end ?? start).slice(8)); d++)
    out.push(`${start.slice(0, 8)}${String(d).padStart(2, "0")}`);
  return out;
}
/**
 * The rows of a ministry's roster in the month: every date on its weekday, or,
 * for "qualquer dia" ministries, one row per week (keyed by its first day).
 */
export function ministryDates(_rosters: Roster[], ministry: Ministry, month: string) {
  if (ministry.weekday === null) return weeksOf(month).map((w) => w.start);
  return datesOn(month, ministry.weekday);
}
/** The real day served on a roster row: the date, or the confirmed day of the week (or null). */
export function servedDate(rosters: Roster[], ministry: Ministry, row: string) {
  if (ministry.weekday !== null) return row;
  return (
    rosters.find((r) => r.ministry_id === ministry.id && r.date === row)?.confirmed_date ?? null
  );
}
/** "Domingo", or "Qualquer dia". */
export function ministryDayLabel(ministry: Ministry) {
  return ministry.weekday === null ? "Qualquer dia" : (weekdayNames[ministry.weekday] ?? "");
}
/** How many people serve per day: one per named role, or `slots`. */
export function slotCount(ministry: Ministry) {
  return ministry.roles.length || ministry.slots;
}
/** "Holyrics", or "Vaga 2" for plain slots. */
export function slotLabel(ministry: Ministry, index: number) {
  return ministry.roles[index] ?? `Vaga ${index + 1}`;
}
/** The slots of a ministry on a date, always `slotCount(ministry)` long. */
export function rosterSlots(rosters: Roster[], ministry: Ministry, date: string) {
  const saved = rosters.find((r) => r.ministry_id === ministry.id && r.date === date)?.slots ?? [];
  return Array.from({ length: slotCount(ministry) }, (_, i) => saved[i] ?? []);
}
/**
 * People who are in more than one place on the same day, across all
 * ministries: date → person → where ("Mídia · Holyrics").
 */
export function rosterConflicts(data: Pick<JuntaData, "ministries" | "rosters">, month: string) {
  const where = new Map<string, Map<string, string[]>>();
  for (const m of data.ministries)
    for (const row of ministryDates(data.rosters, m, month)) {
      // Weeks still "a combinar" have no day yet, so nothing can clash.
      const date = servedDate(data.rosters, m, row);
      if (!date) continue;
      rosterSlots(data.rosters, m, row).forEach((slot, i) =>
        slot.forEach((id) => {
          if (!where.has(date)) where.set(date, new Map());
          const day = where.get(date)!;
          day.set(id, [
            ...(day.get(id) ?? []),
            m.roles.length ? `${m.name} · ${slotLabel(m, i)}` : m.name,
          ]);
        }),
      );
    }
  for (const day of where.values())
    for (const [id, places] of day) if (places.length < 2) day.delete(id);
  return where;
}

/**
 * Fills the empty slots of the month, keeping what is already there. Each
 * person serves at most once per day; whoever served least this month (and
 * longest ago) goes first.
 */
export function autoRoster(
  data: Pick<JuntaData, "ministries" | "volunteers" | "rosters">,
  month: string,
): Pick<Roster, "ministry_id" | "date" | "slots">[] {
  const result: Pick<Roster, "ministry_id" | "date" | "slots">[] = [];
  const count = new Map<string, number>();
  const last = new Map<string, string>();
  const busy = new Map<string, Set<string>>();
  const mark = (id: string, date: string) => {
    count.set(id, (count.get(id) ?? 0) + 1);
    if ((last.get(id) ?? "") < date) last.set(id, date);
    if (!busy.has(date)) busy.set(date, new Set());
    busy.get(date)!.add(id);
  };
  // What is already filled, this month and before it, counts.
  for (const r of data.rosters)
    if (r.date.slice(0, 7) <= month)
      for (const id of r.slots.flat()) {
        if (r.date.startsWith(month)) mark(id, r.date);
        else if ((last.get(id) ?? "") < r.date) last.set(id, r.date);
      }
  const dates = [
    ...new Set(data.ministries.flatMap((m) => ministryDates(data.rosters, m, month))),
  ].sort();
  for (const date of dates)
    for (const ministry of data.ministries) {
      if (!ministryDates(data.rosters, ministry, month).includes(date)) continue;
      const slots = rosterSlots(data.rosters, ministry, date).map((s) => [...s]);
      const people = data.volunteers
        .filter((v) => v.active && v.ministry_ids.includes(ministry.id))
        .sort((a, b) => a.name.localeCompare(b.name));
      slots.forEach((slot, index) => {
        if (slot.length) return;
        // For named roles, prefer people who have done this role before.
        const experienced = new Set(
          ministry.roles.length
            ? data.rosters
                .filter((r) => r.ministry_id === ministry.id)
                .flatMap((r) => r.slots[index] ?? [])
            : [],
        );
        const pool = people.filter((v) => !busy.get(date)?.has(v.id));
        const fit = pool.filter((v) => experienced.has(v.id));
        const pick = (fit.length ? fit : pool).sort(
          (a, b) =>
            (count.get(a.id) ?? 0) - (count.get(b.id) ?? 0) ||
            (last.get(a.id) ?? "").localeCompare(last.get(b.id) ?? ""),
        )[0];
        if (!pick) return;
        slot.push(pick.id);
        mark(pick.id, date);
      });
      result.push({ ministry_id: ministry.id, date, slots });
    }
  return result;
}

/** A church (tenant). */
export interface Church {
  id: string;
  name: string;
  address: string;
}
/** A church the signed-in person may open, on the church picker. */
export interface ChurchChoice extends Church {
  admin: boolean;
  /** Made for older data: its admin still has to give the name and address. */
  needs_setup: boolean;
}
/** A request for access, by someone who belongs to no church. */
export interface AccessRequest {
  id: string;
  user_name: string;
  email: string;
  status: "pending" | "approved" | "refused";
  created_at: string;
  decided_at: string | null;
}
// ---- Eleições ----
/** A position to fill (e.g. Presbítero) and how many people are elected to it. */
export interface ElectionPosition {
  id: string;
  name: string;
  seats: number;
}
export type ElectionPhase =
  "draft" | "nominating" | "nominations_closed" | "voting" | "voting_closed";
export const electionPhaseLabel: Record<ElectionPhase, string> = {
  draft: "Em preparação",
  nominating: "Indicações abertas",
  nominations_closed: "Escolha dos candidatos",
  voting: "Votação aberta",
  voting_closed: "Resultados",
};
export interface ElectionCandidate {
  id: string;
  name: string;
}
export interface Election {
  id: string;
  title: string;
  positions: ElectionPosition[];
  phase: ElectionPhase;
  /** When the current session (indicações or votação) ends; null: no time limit. */
  ends_at: string | null;
  /** The final candidates of each position, once the admin confirmed them. */
  candidates: Record<string, ElectionCandidate[]>;
  candidates_confirmed: boolean;
  /** Positions whose indicações are shown to everyone (the admin reveals them). */
  nominations_revealed: string[];
  /** Positions whose vote result is shown to everyone. */
  revealed: string[];
  created_at: string;
}
/** An election as one person sees it: their own part and what may be shown. */
export interface ElectionView extends Election {
  /** Server time, to count down with the server's clock. */
  now: string;
  /** This person's names for each position (indicações). */
  my_nominations: Record<string, string[]>;
  /** Positions this person already voted for. */
  my_votes: string[];
  /** How many people took part in the current or last session. */
  nominators: number;
  voters: Record<string, number>;
  /** Names indicated for each position, with how many indicated them: after the session closes,
   * all of them for admins, only the revealed positions for everyone else. */
  nomination_results: Record<string, { name: string; count: number }[]> | null;
  /** Votes of the revealed positions. */
  results: Record<string, { candidate_id: string; name: string; votes: number }[]>;
  /** Blank votes (em branco) of the same positions as `results`. */
  blank: Record<string, number>;
}
/** System area: one church with its numbers. */
export interface SystemChurch {
  id: string;
  name: string;
  address: string;
  created_at: string;
  /** Still the church made for the older data, without name and address. */
  needs_setup: boolean;
  admins: { name: string; email: string; photo_url: string | null }[];
  members: number;
  active_members: number;
}
/** System area: one person who signed in, and where they belong. */
export interface SystemUser {
  id: string;
  name: string;
  email: string;
  photo_url: string | null;
  created_at: string;
  /** The latest use of the app (null if none is recorded). */
  last_seen: string | null;
  churches: { id: string; name: string; admin: boolean }[];
  /** owner: system owner; approved: may register churches; pending/refused: access request. */
  access: "owner" | "approved" | "pending" | "refused" | "member" | "none";
}
/** The church picker: the person's churches and what they may do. */
export interface ChurchesView {
  name: string;
  email: string;
  churches: ChurchChoice[];
  /** System owner (ADMIN_EMAILS): sees the link to the system area. */
  owner: boolean;
  /** System owner, or approved by one: may register churches. */
  can_create: boolean;
  /** This person's latest access request (null if none). */
  request: AccessRequest | null;
}
export interface JuntaData {
  userId: string;
  admin: boolean;
  demo: boolean;
  /** The church everything below belongs to. */
  church: Church;
  /** How many churches this person can switch between. */
  church_count: number;
  /** Login e-mails of the church's admins (admins only see it; empty for members). */
  admin_emails: string[];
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
  meetings: Meeting[];
  foods: Food[];
  food_categories: FoodCategory[];
  basket_types: BasketType[];
  baskets: Basket[];
  food_moves: FoodMove[];
  ministries: Ministry[];
  volunteers: Volunteer[];
  rosters: Roster[];
  roster_views: RosterView[];
}
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  photo_url: string | null;
  /** The church the session is in; null until one is picked. */
  church_id: string | null;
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
/** A one-off event on the Escalas calendar, such as a meeting: who comes, where or the link. */
export interface Meeting {
  id: string;
  title: string;
  date: string;
  time: string;
  end_time: string | null;
  /** Members who should be there. */
  member_ids: string[];
  mode: "presencial" | "online";
  /** Presencial: the place ("Sala 2 da igreja") and its address. */
  place: string;
  address: string;
  /** Online: the meeting link. */
  link: string;
  notes: string;
  /** Secret part of the event's public link, made the first time someone shares it. */
  share_token?: string;
  created_at: string;
}
/** What the public link of an event shows: no list of who comes. */
export type PublicMeeting = Pick<
  Meeting,
  "title" | "date" | "time" | "end_time" | "mode" | "place" | "address" | "link" | "notes"
>;
export function monthMeetings(meetings: Meeting[], month: string) {
  return meetings
    .filter((m) => m.date.startsWith(month))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}
/** "qui, 18 de dez · 19:30–21:00". */
export function meetingWhen(m: Pick<Meeting, "date" | "time" | "end_time">) {
  const day = dateLabel(m.date, { weekday: "short", day: "numeric", month: "short" }).replaceAll(
    ".",
    "",
  );
  return `${day} · ${m.time}${m.end_time ? `–${m.end_time}` : ""}`;
}

export function monthVisits(visits: Visit[], month: string) {
  return visits
    .filter((v) => v.status !== "pending" && v.date?.startsWith(month))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

/** Who serves next Sunday (today, if it is Sunday): diáconos per service and each Sunday ministry. */
export function sundayLineup(
  data: Pick<
    JuntaData,
    "assignments" | "schedules" | "services" | "members" | "ministries" | "rosters" | "volunteers"
  >,
) {
  const today = localDate();
  const date = addDays(today, (7 - new Date(`${today}T12:00:00`).getDay()) % 7);
  const visible = new Set(data.schedules.map((s) => s.id));
  const names = new Map(data.volunteers.map((v) => [v.id, v.name]));
  const services = data.services
    .map((s) => ({
      id: s.id,
      name: s.name,
      time: s.time,
      member_ids: data.assignments
        .filter(
          (a) =>
            a.date === date && a.service_id === s.id && a.member_id && visible.has(a.schedule_id),
        )
        .map((a) => a.member_id!),
      people: data.assignments
        .filter(
          (a) =>
            a.date === date && a.service_id === s.id && a.member_id && visible.has(a.schedule_id),
        )
        .map((a) => data.members.find((m) => m.id === a.member_id)?.name.split(" ")[0])
        .filter((n): n is string => Boolean(n)),
    }))
    .filter((x) => x.people.length)
    .sort((a, b) => a.time.localeCompare(b.time));
  const ministries = data.ministries
    .filter((m) => m.weekday === 0)
    .map((m) => {
      const slots = rosterSlots(data.rosters, m, date);
      const filled = slots.filter((s) => s.length);
      return {
        id: m.id,
        name: m.name,
        people: filled.map((s) => s.map((id) => names.get(id) ?? "?").join(" & ")),
        vacancies: slots.length - filled.length,
      };
    });
  return { date, services, ministries };
}
