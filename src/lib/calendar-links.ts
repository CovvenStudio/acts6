import type { PublicMeeting } from "./junta-types";

/** The end of an event: its end time, or one hour after it starts. */
function endOf(m: PublicMeeting) {
  if (m.end_time) return m.end_time;
  const [h, min] = m.time.split(":").map(Number);
  return `${String(Math.min(23, (h ?? 0) + 1)).padStart(2, "0")}:${String(min ?? 0).padStart(2, "0")}`;
}
const stamp = (date: string, time: string) =>
  `${date.replaceAll("-", "")}T${time.replace(":", "")}00`;
function where(m: PublicMeeting) {
  return m.mode === "online" ? m.link : [m.place, m.address].filter(Boolean).join(", ");
}
function details(m: PublicMeeting) {
  return [m.mode === "online" ? `Link: ${m.link}` : "", m.notes].filter(Boolean).join("\n\n");
}

/** "Adicionar ao Google Agenda". */
export function googleCalendarUrl(m: PublicMeeting) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: m.title,
    dates: `${stamp(m.date, m.time)}/${stamp(m.date, endOf(m))}`,
    ctz: "Europe/Lisbon",
    details: details(m),
    location: where(m),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** An .ics file for Apple, Outlook and other calendars. */
export function icsFile(m: PublicMeeting) {
  const esc = (t: string) =>
    t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Diakon6//Evento//PT",
    "BEGIN:VEVENT",
    `UID:${stamp(m.date, m.time)}-${m.title.length}@diakon6`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;TZID=Europe/Lisbon:${stamp(m.date, m.time)}`,
    `DTEND;TZID=Europe/Lisbon:${stamp(m.date, endOf(m))}`,
    `SUMMARY:${esc(m.title)}`,
    where(m) ? `LOCATION:${esc(where(m))}` : "",
    details(m) ? `DESCRIPTION:${esc(details(m))}` : "",
    m.mode === "online" ? `URL:${m.link}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  return new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
}
