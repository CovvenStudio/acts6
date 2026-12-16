import type { JuntaData, Member, Ministry } from "./junta-types";
import { addDays, autoRoster, localDate, weekStart } from "./junta-types";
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

const demoMinistries: Ministry[] = [
  {
    id: "min-parking",
    name: "Estacionamento",
    description: "Organizar a entrada e as vagas",
    slots: 3,
    roles: [],
    weekday: 0,
    created_at: "2026-11-01T12:00:00Z",
  },
  {
    id: "min-welcome",
    name: "Recepção",
    description: "Receber quem chega",
    slots: 2,
    roles: [],
    weekday: 0,
    created_at: "2026-11-01T12:00:00Z",
  },
  {
    id: "min-breakfast",
    name: "Pequeno Almoço",
    description: "Café antes do culto",
    slots: 1,
    roles: [],
    weekday: 0,
    created_at: "2026-11-01T12:00:00Z",
  },
  {
    id: "min-media",
    name: "Mídia",
    description: "Projeção, transmissão e equipamentos",
    slots: 4,
    roles: ["Holyrics", "Transmissão/Gravação", "Equipamentos/Processos", "Classe Novos Membros"],
    weekday: 0,
    created_at: "2026-11-01T12:00:00Z",
  },
];
const demoVolunteers = (
  [
    ["Artur", "min-parking"],
    ["Bento", "min-parking"],
    ["Caio", "min-parking"],
    ["Davi", "min-parking"],
    ["Elias", "min-parking"],
    ["Fábio", "min-parking"],
    ["Clara", "min-welcome"],
    ["Eva", "min-welcome"],
    ["Lia", "min-welcome"],
    ["Marta", "min-welcome"],
    ["Rute", "min-welcome min-breakfast"],
    ["Ana", "min-breakfast"],
    ["Joana", "min-breakfast"],
    ["Sara", "min-breakfast"],
    ["Gael", "min-media"],
    ["Ivo", "min-media"],
    ["Lucas", "min-media"],
    ["Nina", "min-media"],
    ["Otto", "min-media"],
    ["Hugo", "min-parking min-media"],
  ] as const
).map(([name, ministries], i) => ({
  id: `vol-${i}`,
  name,
  phone: "",
  ministry_ids: ministries.split(" "),
  active: true,
  notes: "",
  created_at: "2026-11-01T12:00:00Z",
}));
const demoRosters = autoRoster(
  { ministries: demoMinistries, volunteers: demoVolunteers, rosters: [] },
  month,
)
  .map((r) => ({ ...r, id: `${r.ministry_id}:${r.date}`, updated_at: "2026-11-30T12:00:00Z" }))
  // One conflict to show the alert: the person of Estacionamento's first slot
  // on the third Sunday is also put on Mídia's equipment that day.
  .map((r, _, all) => {
    const parking = all.filter((x) => x.ministry_id === "min-parking")[2];
    return r.ministry_id === "min-media" && r.date === parking?.date
      ? { ...r, slots: r.slots.map((s, i) => (i === 2 ? (parking.slots[0] ?? s) : s)) }
      : r;
  });

export const demoData: JuntaData = {
  userId: "demo-user",
  admin: true,
  demo: true,
  church: {
    id: "demo-church",
    name: "Igreja Presbiteriana Central",
    address: "Rua da Esperança, 120, Lisboa",
  },
  church_count: 1,
  owner: false,
  pending_requests: 0,
  admin_emails: ["membro1@exemplo.com"],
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
      url: "/escalas?mes=2026-12",
    },
  ],
  swaps: [],
  families: [
    {
      id: "family-1",
      name: "Família Carvalho",
      members: ["Ricardo Carvalho", "Sofia Carvalho", "Tomás (filho)"],
      address: "Rua das Flores, 12, 2.º Esq., Lisboa",
      phone: "+351 912 345 678",
      notes: "Mudaram-se há pouco para o bairro.",
      created_at: "2026-11-20T12:00:00Z",
    },
    {
      id: "family-2",
      name: "Família Mendes",
      members: ["Paulo Mendes", "Rita Mendes"],
      address: "Av. da Liberdade, 140, Lisboa",
      phone: "+351 913 222 111",
      notes: "",
      created_at: "2026-11-21T12:00:00Z",
    },
    {
      id: "family-3",
      name: "Família Rocha",
      members: ["Helena Rocha", "Manuel Rocha"],
      address: "Rua do Sol, 5, Amadora",
      phone: "+351 966 777 888",
      notes: "Dona Helena está a recuperar de uma cirurgia.",
      created_at: "2026-11-22T12:00:00Z",
    },
    ...(
      [
        [
          "family-4",
          "Família Antunes",
          "Rua da Esperança, 8, Loures",
          "+351 915 111 222",
          ["Carla Antunes", "José Antunes", "Inês (filha)", "Rui (filho)"],
        ],
        [
          "family-5",
          "Família Barros",
          "Travessa do Carmo, 3, Lisboa",
          "+351 926 333 444",
          ["Luísa Barros", "António Barros"],
        ],
        [
          "family-6",
          "Família Costa",
          "Rua Nova, 21, Odivelas",
          "+351 932 555 666",
          ["Marta Costa", "Bruno Costa", "Leonor (filha)", "Duarte (filho)", "Avó Graça"],
        ],
        [
          "family-7",
          "Dona Fernanda Lopes",
          "Bairro Alto, 44, Lisboa",
          "+351 961 777 000",
          ["Fernanda Lopes"],
        ],
      ] as [string, string, string, string, string[]][]
    ).map(([id, name, address, phone, members]) => ({
      id,
      name,
      members,
      address,
      phone,
      notes: "",
      created_at: "2026-11-01T12:00:00Z",
    })),
  ],
  visits: [
    {
      id: "visit-1",
      family_id: "family-1",
      week_start: thisWeek,
      member_ids: ["demo-0", "demo-1"],
      devotional_id: "demo-1",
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
      devotional_id: "demo-0",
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
      devotional_id: "demo-3",
      status: "done",
      date: addDays(thisWeek, -4),
      time: "18:00",
      notes: "",
      created_at: "2026-11-25T12:00:00Z",
    },
  ],
  foods: [
    ["food-arroz", "Arroz", "kg"],
    ["food-massa", "Massa", "pacote"],
    ["food-feijao", "Feijão", "lata"],
    ["food-atum", "Atum", "lata"],
    ["food-azeite", "Azeite", "L"],
    ["food-leite", "Leite", "L"],
    ["food-acucar", "Açúcar", "kg"],
    ["food-bolachas", "Bolachas", "pacote"],
  ].map(([id, name, unit]) => ({
    id: id!,
    name: name!,
    unit: unit!,
    created_at: "2026-11-01T12:00:00Z",
  })),
  basket_types: [
    {
      id: "basket-small",
      name: "Cabaz pequeno",
      description: "Para 1 a 2 pessoas",
      items: [
        { food_id: "food-arroz", quantity: 1 },
        { food_id: "food-massa", quantity: 2 },
        { food_id: "food-feijao", quantity: 2 },
        { food_id: "food-atum", quantity: 2 },
        { food_id: "food-leite", quantity: 3 },
        { food_id: "food-acucar", quantity: 1 },
      ],
      created_at: "2026-11-01T12:00:00Z",
    },
    {
      id: "basket-family",
      name: "Cabaz familiar",
      description: "Para 3 a 5 pessoas",
      items: [
        { food_id: "food-arroz", quantity: 3 },
        { food_id: "food-massa", quantity: 4 },
        { food_id: "food-feijao", quantity: 4 },
        { food_id: "food-atum", quantity: 4 },
        { food_id: "food-azeite", quantity: 1 },
        { food_id: "food-leite", quantity: 6 },
        { food_id: "food-acucar", quantity: 1 },
        { food_id: "food-bolachas", quantity: 2 },
      ],
      created_at: "2026-11-01T12:00:00Z",
    },
  ],
  baskets: [
    {
      id: "bk-1",
      family_id: "family-4",
      type_id: "basket-family",
      month,
      filled: { "food-arroz": 3, "food-massa": 4, "food-feijao": 2, "food-leite": 6 },
      delivered_at: null,
      created_at: "2026-12-01T12:00:00Z",
      updated_at: "2026-12-05T12:00:00Z",
    },
    {
      id: "bk-2",
      family_id: "family-7",
      type_id: "basket-small",
      month,
      filled: {
        "food-arroz": 1,
        "food-massa": 2,
        "food-feijao": 2,
        "food-atum": 2,
        "food-leite": 3,
        "food-acucar": 1,
      },
      delivered_at: "2026-12-06T12:00:00Z",
      created_at: "2026-12-01T12:00:00Z",
      updated_at: "2026-12-06T12:00:00Z",
    },
    {
      id: "bk-3",
      family_id: "family-6",
      type_id: "basket-family",
      month,
      filled: {},
      delivered_at: null,
      created_at: "2026-12-01T12:00:00Z",
      updated_at: "2026-12-01T12:00:00Z",
    },
    {
      id: "bk-4",
      family_id: "family-5",
      type_id: "basket-small",
      month,
      filled: { "food-arroz": 1, "food-massa": 2 },
      delivered_at: null,
      created_at: "2026-12-02T12:00:00Z",
      updated_at: "2026-12-04T12:00:00Z",
    },
  ],
  food_categories: [],
  meetings: [
    {
      id: "meeting-1",
      title: "Reunião da Junta Diaconal",
      date: addDays(thisWeek, 9),
      time: "20:00",
      end_time: "21:30",
      member_ids: ["demo-0", "demo-1", "demo-2", "demo-3"],
      mode: "presencial",
      place: "Sala 2 da igreja",
      address: "Rua da Igreja, 10, Lisboa",
      link: "",
      notes: "Pauta: cabazes de Natal e escala de janeiro.",
      created_at: "2026-12-01T12:00:00Z",
    },
  ],
  food_moves: [
    ...(
      [
        ["food-arroz", 8],
        ["food-massa", 10],
        ["food-feijao", 6],
        ["food-atum", 4],
        ["food-azeite", 1],
        ["food-leite", 12],
        ["food-acucar", 2],
      ] as const
    ).map(([food_id, quantity]) => ({
      id: `mv-a-${food_id}`,
      food_id,
      quantity,
      kind: "in" as const,
      note: "Recolha de novembro",
      date: "2026-11-30",
      by: "Gabriel Oliveira",
      created_at: "2026-11-30T18:00:00Z",
    })),
    ...(
      [
        ["food-bolachas", 3],
        ["food-atum", 2],
      ] as const
    ).map(([food_id, quantity]) => ({
      id: `mv-b-${food_id}`,
      food_id,
      quantity,
      kind: "in" as const,
      note: "Doação da Família Mendes",
      date: "2026-12-07",
      by: "Paulo Ferreira",
      created_at: "2026-12-07T11:00:00Z",
    })),
  ],
  ministries: demoMinistries,
  volunteers: demoVolunteers,
  rosters: demoRosters,
  roster_views: [
    {
      id: "demo-view-sunday",
      name: "Domingo: acolhimento",
      ministry_ids: ["min-parking", "min-welcome", "min-breakfast"],
      kind: "custom",
      created_at: "2026-11-01T12:00:00Z",
    },
  ],
};
