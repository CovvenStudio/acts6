import { useState, type FormEvent } from "react";
import { Bell, CalendarX, CheckCheck, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Avatar, Tag, Empty, Field, PhoneInput, LevelTag } from "./junta-common";
import { dateLabel, localDate } from "@/lib/junta-types";
import { findMe } from "@/lib/junta-types";
import { saveProfile, readNotifications } from "@/lib/junta.functions";
import { PushSettings } from "./junta-push";
import { Busy } from "./loader";

export function Profile() {
  const { data, act, setOpenAvailability } = useJunta();
  const [busy, setBusy] = useState(false);
  const me = findMe(data);
  const today = localDate();
  const myDays = data.availability
    .filter((a) => a.user_id === data.userId && a.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const unread = data.notifications.filter((n) => !n.read).length;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = { name: String(f.get("name")), phone: String(f.get("phone")) };
    setBusy(true);
    await act(
      () => saveProfile({ data: values }),
      "Perfil atualizado.",
      (d) => ({
        ...d,
        profile: { ...d.profile, ...values },
        members: d.members.map((m) => (m.user_id === d.userId ? { ...m, ...values } : m)),
      }),
    );
    setBusy(false);
  }

  return (
    <div className="profile-layout">
      <h1 className="welcome-heading">Meu perfil</h1>
      <div className="profile-title">
        <Avatar name={data.profile.name || "Membro"} photo={data.profile.photo_url} />
        <div>
          <h2 className="text-lg font-bold">{data.profile.name}</h2>
          <div className="meta-line mt-1">
            <Mail />
            {data.profile.email}
          </div>
          <div className="flex flex-wrap gap-1 mt-2">
            <Tag>{data.admin ? "Administrador" : "Membro"}</Tag>
            {data.functions
              .filter((f) => me?.function_ids.includes(f.id))
              .map((f) => (
                <Tag key={f.id} tone="neutral">
                  {f.name}
                </Tag>
              ))}
            {me && <LevelTag level={me.level} />}
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="mb-10">
        <Field label="Nome">
          <input name="name" required minLength={2} defaultValue={data.profile.name} />
        </Field>
        <Field label="Telefone / WhatsApp">
          <PhoneInput name="phone" defaultValue={data.profile.phone} />
        </Field>
        <Button disabled={busy}>{busy ? <Busy>Salvando…</Busy> : "Salvar perfil"}</Button>
      </form>

      <section className="mb-10">
        <div className="section-heading">
          <h2>
            <CalendarX />
            Minhas indisponibilidades
          </h2>
          <Button variant="outline" size="sm" onClick={() => setOpenAvailability(true)}>
            Marcar datas
          </Button>
        </div>
        {myDays.length ? (
          <div className="flex flex-wrap gap-2">
            {myDays.map((d) => (
              <Tag key={d.id} tone="neutral">
                {dateLabel(d.date, { weekday: "short", day: "numeric", month: "short" })}
                {d.reason ? ` · ${d.reason}` : ""}
              </Tag>
            ))}
          </div>
        ) : (
          <p className="help-text">
            Nenhuma data marcada. Avise quando não puder servir, antes da escala ser gerada.
          </p>
        )}
      </section>

      <section id="notificacoes">
        <div className="section-heading">
          <h2>
            <Bell />
            Notificações
          </h2>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                act(
                  () => readNotifications(),
                  "Notificações marcadas como lidas.",
                  (d) => ({
                    ...d,
                    notifications: d.notifications.map((n) => ({ ...n, read: true })),
                  }),
                )
              }
            >
              <CheckCheck />
              Marcar como lidas
            </Button>
          )}
        </div>
        <PushSettings />
        {data.notifications.length ? (
          data.notifications.map((n) => (
            <div className="notification-item" key={n.id}>
              <div className="flex items-center gap-2">
                <strong className="text-sm">{n.title}</strong>
                {!n.read && <Tag tone="info">Nova</Tag>}
              </div>
              <p>{n.message}</p>
              <small className="help-text">
                {new Date(n.created_at).toLocaleString("pt-BR", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            </div>
          ))
        ) : (
          <Empty title="Sem notificações" />
        )}
      </section>
    </div>
  );
}
