import { useState, type FormEvent } from "react";
import {
  Copy,
  ExternalLink,
  MapPin,
  Pencil,
  Share2,
  Trash2,
  UsersRound,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Avatar, Field, LevelTag, Modal, Submit } from "./junta-common";
import { askConfirm } from "@/lib/confirm";
import { showFormHint } from "@/lib/form-hint";
import { deleteMeeting, getMeetingLink, saveMeeting } from "@/lib/junta.functions";
import { dateLabel, findMe, localDate, meetingWhen, type Meeting } from "@/lib/junta-types";

/** An evento avulso on the calendar: its title, the time and who comes. */
export function MeetingEvent({
  m,
  className,
  showDate = false,
  onOpen,
}: {
  m: Meeting;
  className: string;
  showDate?: boolean;
  onOpen: (m: Meeting) => void;
}) {
  const { data } = useJunta();
  const me = findMe(data);
  const shown = m.member_ids.slice(0, 4);
  const more = m.member_ids.length - shown.length;
  const Icon = m.mode === "online" ? Video : UsersRound;
  return (
    <button type="button" className={`${className} meeting`} onClick={() => onOpen(m)}>
      <span className="cal-event-head">
        <span className="cal-event-title">
          <Icon size={13} />
          {m.title}
        </span>
        <span className="cal-event-time">
          {showDate
            ? `${dateLabel(m.date, { weekday: "short", day: "numeric" }).replace(".", "")} · `
            : ""}
          {m.time}
        </span>
      </span>
      <span className="cal-event-people">
        {shown.map((id) => {
          const index = data.members.findIndex((x) => x.id === id);
          const p = data.members[index];
          if (!p) return null;
          return (
            <span key={id} className={`cal-person ${me?.id === id ? "me" : ""}`}>
              <Avatar name={p.name} variant={index} photo={p.photo_url} />
              <span className="cal-person-name">
                {me?.id === id ? "Você" : p.name.trim().split(" ")[0]}
              </span>
            </span>
          );
        })}
        {more > 0 && <span className="cal-event-gap">+{more}</span>}
      </span>
    </button>
  );
}

/** The details of an evento avulso: when, where (or the link), who comes and the notes. */
export function MeetingDetails({
  meeting,
  onClose,
  onEdit,
}: {
  meeting: Meeting;
  onClose: () => void;
  onEdit: (m: Meeting) => void;
}) {
  const { data, act } = useJunta();
  const m = data.meetings.find((x) => x.id === meeting.id) ?? meeting;
  const me = findMe(data);
  const [sharing, setSharing] = useState(false);
  /** The event's public link: on a phone the share sheet (WhatsApp…), elsewhere the clipboard. */
  async function share() {
    setSharing(true);
    try {
      const token = data.demo ? "demo" : await getMeetingLink({ data: { id: m.id } });
      const url = `${window.location.origin}/evento/${token}`;
      const text = `${m.title} — ${meetingWhen(m)}`;
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        try {
          await navigator.share({ title: m.title, text, url });
        } catch {
          /* closed */
        }
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link do evento copiado.", {
          description: "Quem abrir vê o dia, o local ou o link, e pode pôr no calendário.",
        });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar o link.");
    } finally {
      setSharing(false);
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(m.link);
      toast.success("Link copiado.");
    } catch {
      toast.info(m.link);
    }
  }
  async function remove() {
    if (
      !(await askConfirm(
        `Excluir “${m.title}”?${m.date >= localDate() ? " Os presentes são avisados do cancelamento." : ""}`,
        { confirmLabel: "Excluir", danger: true },
      ))
    )
      return;
    const ok = await act(
      () => deleteMeeting({ data: { id: m.id } }),
      "Evento excluído.",
      (d) => ({ ...d, meetings: d.meetings.filter((x) => x.id !== m.id) }),
    );
    if (ok) onClose();
  }
  return (
    <Modal
      title={m.title}
      description={`${meetingWhen(m)} · ${m.mode === "online" ? "Online" : "Presencial"}`}
      open
      onClose={onClose}
    >
      <dl className="visit-details">
        {m.mode === "online" ? (
          <>
            <dt>Link</dt>
            <dd>
              <span className="meeting-link-box">
                <Video size={16} />
                <span className="meeting-link">{m.link}</span>
                <span className="meeting-link-actions">
                  <Button size="sm" variant="outline" onClick={() => void copyLink()}>
                    <Copy />
                    Copiar
                  </Button>
                  <Button size="sm" className="meeting-join" asChild>
                    <a href={m.link} target="_blank" rel="noreferrer">
                      Entrar
                      <ExternalLink />
                    </a>
                  </Button>
                </span>
              </span>
            </dd>
          </>
        ) : (
          <>
            {m.place && (
              <>
                <dt>Local</dt>
                <dd>{m.place}</dd>
              </>
            )}
            {m.address && (
              <>
                <dt>Morada</dt>
                <dd>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.address)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MapPin size={14} />
                    {m.address}
                  </a>
                </dd>
              </>
            )}
          </>
        )}
        <dt>Presentes</dt>
        <dd className="visit-people">
          {m.member_ids.map((id) => {
            const index = data.members.findIndex((x) => x.id === id);
            const p = data.members[index];
            if (!p) return null;
            return (
              <span key={id} className={`visit-person ${me?.id === id ? "me" : ""}`}>
                <Avatar name={p.name} variant={index} photo={p.photo_url} />
                {p.name}
                <LevelTag level={p.level} short />
              </span>
            );
          })}
        </dd>
        {m.notes && (
          <>
            <dt>Observações</dt>
            <dd className="meeting-notes">{m.notes}</dd>
          </>
        )}
      </dl>
      <div className="dialog-submit">
        <Button
          variant="outline"
          className="mr-auto"
          disabled={sharing}
          onClick={() => void share()}
        >
          <Share2 />
          Partilhar
        </Button>
        {data.admin && (
          <>
            <Button variant="ghost" className="text-destructive" onClick={() => void remove()}>
              <Trash2 />
              Excluir
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                onClose();
                onEdit(m);
              }}
            >
              <Pencil />
              Editar
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Marca (or changes) an evento avulso: a meeting with who should come and where. */
export function MeetingForm({
  meeting,
  date,
  onClose,
}: {
  meeting: Meeting | null;
  date: string;
  onClose: () => void;
}) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Meeting["mode"]>(meeting?.mode ?? "presencial");
  const [picked, setPicked] = useState<string[]>(meeting?.member_ids ?? []);
  const people = data.members.filter((m) => m.active);
  const all = people.length > 0 && people.every((p) => picked.includes(p.id));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const text = (name: string) => String(f.get(name) ?? "").trim();
    const values = {
      title: text("title"),
      date: text("date"),
      time: text("time"),
      end_time: text("end_time") || null,
      member_ids: picked,
      mode,
      place: mode === "presencial" ? text("place") : "",
      address: mode === "presencial" ? text("address") : "",
      link: mode === "online" ? text("link") : "",
      notes: text("notes"),
    };
    if (!values.member_ids.length) {
      showFormHint(form.querySelector(".visit-pick"), "Escolha quem deve estar presente.");
      return;
    }
    if (mode === "online" && !/^https?:\/\//.test(values.link)) {
      showFormHint(
        form.querySelector('input[name="link"]'),
        "Cole o link da reunião (começa por https://).",
      );
      return;
    }
    if (values.end_time && values.end_time <= values.time) {
      showFormHint(
        form.querySelector('input[name="end_time"]'),
        "O fim tem de ser depois do início.",
      );
      return;
    }
    setBusy(true);
    const ok = await act(
      () => saveMeeting({ data: { ...values, ...(meeting ? { id: meeting.id } : {}) } }),
      meeting ? "Evento atualizado." : "Evento marcado. Os presentes foram avisados.",
      (d) => ({
        ...d,
        meetings: meeting
          ? d.meetings.map((x) => (x.id === meeting.id ? { ...x, ...values } : x))
          : [
              ...d.meetings,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title={meeting ? "Editar evento" : "Novo evento"}
      description="Um evento avulso no calendário, como uma reunião. Os presentes recebem um aviso."
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Título">
          <input
            name="title"
            required
            minLength={2}
            maxLength={80}
            defaultValue={meeting?.title}
            placeholder="Ex.: Reunião da Junta Diaconal"
          />
        </Field>
        <div className="meeting-when">
          <Field label="Dia">
            <input name="date" type="date" required defaultValue={meeting?.date ?? date} />
          </Field>
          <Field label="Início">
            <input name="time" type="time" required defaultValue={meeting?.time ?? "20:00"} />
          </Field>
          <Field label="Fim (opcional)">
            <input name="end_time" type="time" defaultValue={meeting?.end_time ?? ""} />
          </Field>
        </div>

        <div className="field meeting-people-head">
          Quem deve estar presente
          <button
            type="button"
            className="link-button"
            onClick={() => setPicked(all ? [] : people.map((p) => p.id))}
          >
            {all ? "Limpar" : "Selecionar todos"}
          </button>
        </div>
        <div className="visit-pick">
          {people.map((p, i) => (
            <label className="form-check" key={p.id}>
              <input
                type="checkbox"
                checked={picked.includes(p.id)}
                onChange={(e) =>
                  setPicked(
                    e.currentTarget.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id),
                  )
                }
              />
              <Avatar name={p.name} variant={i} photo={p.photo_url} />
              {p.name}
              <LevelTag level={p.level} />
            </label>
          ))}
        </div>

        <div className="field">Formato</div>
        <div className="segmented meeting-mode">
          {(
            [
              ["presencial", "Presencial", UsersRound],
              ["online", "Online", Video],
            ] as const
          ).map(([id, label, Icon]) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="sm"
              className={mode === id ? "selected" : ""}
              onClick={() => setMode(id)}
            >
              <Icon />
              {label}
            </Button>
          ))}
        </div>
        {mode === "presencial" ? (
          <>
            <Field label="Local">
              <input
                name="place"
                maxLength={120}
                defaultValue={meeting?.place}
                placeholder="Ex.: Sala 2 da igreja"
              />
            </Field>
            <Field label="Morada">
              <input
                name="address"
                maxLength={200}
                defaultValue={meeting?.address}
                placeholder="Rua, número, localidade"
              />
            </Field>
          </>
        ) : (
          <Field label="Link da reunião">
            <input
              name="link"
              maxLength={500}
              defaultValue={meeting?.link}
              placeholder="https://meet.google.com/…"
            />
          </Field>
        )}
        <Field label="Observações (opcional)">
          <textarea
            name="notes"
            rows={3}
            maxLength={1000}
            defaultValue={meeting?.notes}
            placeholder="Ex.: pauta, o que levar"
          />
        </Field>
        <Submit busy={busy} label={meeting ? "Salvar" : "Marcar evento"} onCancel={onClose} />
      </form>
    </Modal>
  );
}
