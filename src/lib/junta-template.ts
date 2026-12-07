import type { Service, ServiceFunction } from "./junta-types";

/**
 * The Junta's usual calendar, used to start a new database and by the demo.
 * Times are a starting point: the admin adjusts them in "Cultos e eventos".
 */
export function juntaTemplate(id: () => string = () => crypto.randomUUID()): {
  functions: ServiceFunction[];
  services: Service[];
} {
  const diacono: ServiceFunction = { id: id(), name: "Diácono" };
  const duty = (name: string, optional = false) => ({ id: id(), name, optional });
  const service = (
    s: Omit<Service, "id" | "active" | "event_date" | "fixed_member_id" | "skip_dates">,
  ): Service => ({
    id: id(),
    active: true,
    event_date: null,
    fixed_member_id: null,
    skip_dates: [],
    ...s,
  });
  return {
    functions: [diacono],
    services: [
      service({
        name: "Culto de Adoração",
        weekday: 0,
        week_of_month: null,
        time: "10:00",
        demands: { [diacono.id]: 2 },
        duties: [duty("Oração do ofertório / Devocional")],
      }),
      service({
        name: "Reunião de Oração",
        weekday: 0,
        week_of_month: null,
        time: "18:00",
        demands: { [diacono.id]: 1 },
        duties: [duty("Devocional", true)],
      }),
      service({
        name: "Curso de Teologia",
        weekday: 2,
        week_of_month: null,
        time: "20:00",
        demands: { [diacono.id]: 1 },
        duties: [],
      }),
      service({
        name: "Dia da Família",
        weekday: 6,
        week_of_month: 1,
        time: "09:00",
        demands: { [diacono.id]: 2 },
        duties: [duty("Abertura"), duty("Almoço")],
      }),
      service({
        name: "Grandes e Miúdos",
        weekday: 6,
        week_of_month: 1,
        time: "09:00",
        demands: { [diacono.id]: 1 },
        duties: [],
      }),
      service({
        name: "Encontro de Líderes",
        weekday: 6,
        week_of_month: 3,
        time: "09:00",
        demands: { [diacono.id]: 1 },
        duties: [],
      }),
    ],
  };
}
