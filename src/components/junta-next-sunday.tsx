import { ArrowRight, CalendarDays } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Tag } from "./junta-common";
import { MinistryIcon } from "./junta-roster-grid";
import { addDays, dateLabel, localDate, rosterSlots } from "@/lib/junta-types";

/** Início: who serves next Sunday, diáconos and every ministry, in one card. */
export function NextSunday() {
  const { data } = useJunta();
  const today = localDate();
  const date = addDays(today, (7 - new Date(`${today}T12:00:00`).getDay()) % 7);
  const names = new Map(data.volunteers.map((v) => [v.id, v.name]));
  const visible = new Set(data.schedules.map((s) => s.id));
  const services = data.services
    .map((s) => ({
      service: s,
      people: data.assignments
        .filter(
          (a) =>
            a.date === date && a.service_id === s.id && a.member_id && visible.has(a.schedule_id),
        )
        .map((a) => data.members.find((m) => m.id === a.member_id)?.name.split(" ")[0])
        .filter(Boolean),
    }))
    .filter((x) => x.people.length)
    .sort((a, b) => a.service.time.localeCompare(b.service.time));
  const ministries = data.ministries.filter((m) => m.weekday === 0);
  const ministryTo = data.demo ? "/demo/ministerios" : "/ministerios";

  return (
    <section>
      <div className="section-heading">
        <h2>
          <CalendarDays />
          No próximo domingo
        </h2>
        {date === today ? (
          <Tag tone="info">Hoje</Tag>
        ) : (
          <Tag>{dateLabel(date, { day: "numeric", month: "short" }).replace(".", "")}</Tag>
        )}
      </div>
      <div className="sunday">
        {!services.length && !ministries.length && (
          <p className="help-text">Ninguém escalado ainda para este domingo.</p>
        )}
        {services.map(({ service, people }) => (
          <div className="sunday-row" key={service.id}>
            <span className="sunday-what">
              <strong>Diáconos · {service.time}</strong>
              <small>{service.name}</small>
            </span>
            <span className="sunday-who">{people.join(", ")}</span>
          </div>
        ))}
        {ministries.map((m) => {
          const slots = rosterSlots(data.rosters, m, date);
          const filled = slots.filter((s) => s.length);
          const open = slots.length - filled.length;
          return (
            <div className="sunday-row" key={m.id}>
              <span className="sunday-what">
                <strong>
                  <MinistryIcon name={m.name} size={13} />
                  {m.name}
                </strong>
              </span>
              <span className="sunday-who">
                {filled.map((s) => s.map((id) => names.get(id)).join(" & ")).join(", ")}
                {!filled.length && <span className="text-muted-foreground">Sem escala</span>}
                {filled.length > 0 && open > 0 && (
                  <span className="sunday-gap">
                    {" "}
                    · {open} {open === 1 ? "vaga" : "vagas"}
                  </span>
                )}
              </span>
            </div>
          );
        })}
        <div className="sunday-foot">
          <Button variant="outline" size="sm" asChild>
            <Link to={data.demo ? "/demo/escalas" : "/escalas"}>Escala dos diáconos</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to={ministryTo}>
              Ministérios <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
