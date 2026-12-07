import type { JuntaData, Member } from "./junta-types";
import { addDays, localDate, weekStart } from "./junta-types";
import { juntaTemplate } from "./junta-template";
import { generateSchedule } from "./scheduler";

// Deterministic ids: the demo is rendered on the server and again in the browser.
let counter = 0;
const demoId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
const { functions, services: templateServices } = juntaTemplate(demoId);
const [diacono] = functions;
// In the demo, Marcos always leads the Curso de Teologia.
const services = templateServices.map((s) =>
  s.name === "Curso de Teologia" ? { ...s, fixed_member_id: "demo-1" } : s,
);

const names = [
  "Gabriel Oliveira",
  "Marcos Almeida",
  "Paulo Ferreira",
  "Lucas Ribeiro",
  "André Souza",
  "Tiago Moreira",
];
const members: Member[] = names.map((name, i) => ({
  id: `demo-${i}`,
  user_id: i === 0 ? "demo-user" : null,
  name,
  email: `membro${i + 1}@exemplo.com`,
  phone: "",
  photo_url: null,
  active: true,
  level: i >= 4 ? "trainee" : "oficial",
  monthly_limit: null,
  function_ids: [diacono!.id],
  linked_member_id: null,
  link_rule: null,
  created_at: "2026-12-01T12:00:00Z",
}));

const month = localDate().slice(0, 7);
const thisWeek = weekStart(localDate());
const scheduleId = "demo-month";
const assignments = generateSchedule({
  month,
  members,
  services,
  unavailable: [],
  history: [],
}).map((slot, i) => ({ ...slot, id: `assignment-${i}`, schedule_id: scheduleId }));

export const demoData: JuntaData = {
  userId: "demo-user",
  admin: true,
  demo: true,
  profile: {
    id: "demo-user",
    name: "Gabriel Oliveira",
    email: "membro1@exemplo.com",
    phone: "",
    photo_url: null,
    created_at: "2026-12-01T12:00:00Z",
  },
  members,
  functions,
  services,
  schedules: [
    {
      id: scheduleId,
      month,
      status: "published",
      public_enabled: false,
      public_token: "demo",
      created_at: "2026-12-01T12:00:00Z",
    },
  ],
  assignments,
  availability: [],
  assets: [
    {
      id: "ac",
      name: "Ar-condicionado do templo",
      location: "Templo",
      category: "Ar-condicionado",
      notes: "",
      photo_url: null,
    },
    {
      id: "sound",
      name: "Mesa de som",
      location: "Templo",
      category: "Som",
      notes: "",
      photo_url: null,
    },
    {
      id: "kitchen",
      name: "Pia da cozinha",
      location: "Cozinha",
      category: "Hidráulica",
      notes: "",
      photo_url: null,
    },
  ],
  maintenance: [
    {
      id: "maintenance-1",
      title: "Revisar ar-condicionado",
      description: "Verificar ruído e limpar os filtros.",
      asset_id: "ac",
      priority: "Alta",
      status: "Aberto",
      owner_id: "demo-user",
      responsible_id: "demo-2",
      due_date: "2026-12-04",
      before_photos: [],
      after_photos: [],
      cost: null,
      recurrence_months: 3,
      created_at: "2026-12-01T12:00:00Z",
      completed_at: null,
    },
    {
      id: "maintenance-2",
      title: "Verificar vazamento na cozinha",
      description: "Vazamento na conexão da torneira.",
      asset_id: "kitchen",
      priority: "Média",
      status: "Em andamento",
      owner_id: "demo-user",
      responsible_id: "demo-4",
      due_date: "2026-12-08",
      before_photos: [],
      after_photos: [],
      cost: null,
      recurrence_months: null,
      created_at: "2026-12-02T12:00:00Z",
      completed_at: null,
    },
    {
      id: "maintenance-3",
      title: "Revisar cabos da mesa de som",
      description: "Inspecionar conexões.",
      asset_id: "sound",
      priority: "Baixa",
      status: "Aberto",
      owner_id: "demo-user",
      responsible_id: null,
      due_date: "2026-12-12",
      before_photos: [],
      after_photos: [],
      cost: null,
      recurrence_months: null,
      created_at: "2026-12-02T12:00:00Z",
      completed_at: null,
    },
  ],
  notifications: [
    {
      id: "notice",
      user_id: "demo-user",
      title: "Escala de dezembro publicada",
      message: "Confira seus próximos compromissos.",
      read: false,
      created_at: "2026-12-01T12:00:00Z",
    },
  ],
  swaps: [],
  families: [
    {
      id: "family-1",
      name: "Família Carvalho",
      address: "Rua das Flores, 12, 2.º Esq., Lisboa",
      phone: "+351 912 345 678",
      notes: "Mudaram-se há pouco para o bairro.",
      created_at: "2026-11-20T12:00:00Z",
    },
    {
      id: "family-2",
      name: "Família Mendes",
      address: "Av. da Liberdade, 140, Lisboa",
      phone: "+351 913 222 111",
      notes: "",
      created_at: "2026-11-21T12:00:00Z",
    },
    {
      id: "family-3",
      name: "Família Rocha",
      address: "Rua do Sol, 5, Amadora",
      phone: "+351 966 777 888",
      notes: "Dona Helena está a recuperar de uma cirurgia.",
      created_at: "2026-11-22T12:00:00Z",
    },
  ],
  visits: [
    {
      id: "visit-1",
      family_id: "family-1",
      week_start: thisWeek,
      member_ids: ["demo-0", "demo-1"],
      status: "scheduled",
      date: addDays(thisWeek, 3),
      time: "19:30",
      notes: "",
      created_at: "2026-12-01T12:00:00Z",
    },
    {
      id: "visit-2",
      family_id: "family-3",
      week_start: addDays(thisWeek, 7),
      member_ids: ["demo-0", "demo-4"],
      status: "pending",
      date: null,
      time: null,
      notes: "Levar uma lembrança.",
      created_at: "2026-12-02T12:00:00Z",
    },
    {
      id: "visit-3",
      family_id: "family-2",
      week_start: addDays(thisWeek, -7),
      member_ids: ["demo-2", "demo-3"],
      status: "done",
      date: addDays(thisWeek, -4),
      time: "18:00",
      notes: "",
      created_at: "2026-11-25T12:00:00Z",
    },
  ],
};
