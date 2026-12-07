import type { JuntaData, Member } from "./junta-types";
import { localDate } from "./junta-types";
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
};
