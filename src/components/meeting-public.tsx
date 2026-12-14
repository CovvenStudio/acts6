import { CalendarDays, CalendarPlus, Clock, MapPin, Navigation, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { googleCalendarUrl, icsFile } from "@/lib/calendar-links";
import { dateLabel, type PublicMeeting } from "@/lib/junta-types";

/** The event as its public link shows it: when, where (or the link) and the notes. */
export function PublicMeetingCard({ meeting: m }: { meeting: PublicMeeting }) {
  const day = dateLabel(m.date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  function downloadIcs() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(icsFile(m));
    a.download = `${m.title.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <article className="pm-card">
      <span className="pm-kicker">Junta Diaconal · Evento</span>
      <h1>{m.title}</h1>
      <ul className="pm-facts">
        <li>
          <Clock size={18} />
          <span>
            <strong className="first-cap">{day}</strong>
            <small>
              {m.time}
              {m.end_time ? ` – ${m.end_time}` : ""}
            </small>
          </span>
        </li>
        {m.mode === "online" ? (
          <li>
            <Video size={18} />
            <span>
              <strong>Online</strong>
              <small className="pm-link">{m.link}</small>
            </span>
          </li>
        ) : (
          (m.place || m.address) && (
            <li>
              <MapPin size={18} />
              <span>
                <strong>{m.place || "Presencial"}</strong>
                {m.address && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.address)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {m.address}
                  </a>
                )}
              </span>
            </li>
          )
        )}
      </ul>
      {m.notes && <p className="pm-notes">{m.notes}</p>}
      {m.mode === "online" ? (
        <Button size="lg" className="pm-primary" asChild>
          <a href={m.link} target="_blank" rel="noreferrer">
            <Video />
            Entrar na reunião
          </a>
        </Button>
      ) : (
        m.address && (
          <Button size="lg" className="pm-primary" asChild>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.address)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation />
              Abrir no mapa
            </a>
          </Button>
        )
      )}
      <div className="pm-calendar">
        <span className="pm-calendar-label">
          <CalendarPlus size={14} />
          Adicionar ao meu calendário
        </span>
        <div className="pm-calendar-options">
          <a className="pm-option" href={googleCalendarUrl(m)} target="_blank" rel="noreferrer">
            <span className="pm-option-icon google">G</span>
            <span>
              <strong>Google Agenda</strong>
              <small>Android e navegador</small>
            </span>
          </a>
          <button type="button" className="pm-option" onClick={downloadIcs}>
            <span className="pm-option-icon apple">
              <CalendarDays size={18} />
            </span>
            <span>
              <strong>Apple / Outlook</strong>
              <small>iPhone, Mac e Windows</small>
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
