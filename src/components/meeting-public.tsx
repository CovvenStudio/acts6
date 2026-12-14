import { CalendarPlus, Clock, ExternalLink, MapPin, Video } from "lucide-react";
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
      <div className="pm-actions">
        {m.mode === "online" && (
          <Button asChild>
            <a href={m.link} target="_blank" rel="noreferrer">
              <Video />
              Entrar na reunião
            </a>
          </Button>
        )}
        <Button variant="outline" asChild>
          <a href={googleCalendarUrl(m)} target="_blank" rel="noreferrer">
            <CalendarPlus />
            Google Agenda
            <ExternalLink className="pm-ext" />
          </a>
        </Button>
        <Button variant="outline" onClick={downloadIcs}>
          <CalendarPlus />
          Outro calendário (.ics)
        </Button>
      </div>
    </article>
  );
}
