import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Bell, CheckCheck, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Empty } from "./junta-common";
import { useMarkRead } from "@/hooks/use-mark-read";
import type { Notification } from "@/lib/junta-types";

const PREVIEW = 3;

function when(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NotificationItem({ n, onOpen }: { n: Notification; onOpen?: () => void }) {
  const navigate = useNavigate();
  const { data } = useJunta();
  // Links are app paths; the demo serves the same pages under /demo.
  const url = n.url && n.url !== "/inicio" ? (data.demo ? `/demo${n.url}` : n.url) : null;
  const body = (
    <>
      <div className="notif-top">
        {!n.read && <span className="notif-dot" aria-label="Nova" />}
        <strong>{n.title}</strong>
        {url && <ChevronRight size={14} className="notif-go" aria-hidden="true" />}
      </div>
      <p>{n.message}</p>
      <small>{when(n.created_at)}</small>
    </>
  );
  return url ? (
    <button
      type="button"
      className={`notif-item clickable ${n.read ? "" : "unread"}`}
      onClick={() => {
        onOpen?.();
        void navigate({ href: url });
      }}
    >
      {body}
    </button>
  ) : (
    <div className={`notif-item ${n.read ? "" : "unread"}`}>{body}</div>
  );
}

/** The bell in the top bar: the latest notifications in a small panel, the rest in Perfil. */
export function NotificationBell() {
  const { data } = useJunta();
  const { unread, markRead } = useMarkRead();
  const [open, setOpen] = useState(false);
  const latest = data.notifications.slice(0, PREVIEW);
  const more = data.notifications.length - latest.length;
  const perfil = data.demo ? "/demo/perfil" : "/perfil";
  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        // Seen once the panel closes, so "new" marks stay visible while reading.
        if (!v) void markRead();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="round-btn"
          title="Notificações"
          aria-label={`Notificações${unread ? `: ${unread} não lidas` : ""}`}
        >
          <Bell size={17} strokeWidth={1.8} />
          {unread > 0 && <span className="round-badge">{unread}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={12} className="notif-pop">
        <header className="notif-pop-head">
          <strong>Notificações</strong>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={() => void markRead()}>
              <CheckCheck />
              Marcar como lidas
            </Button>
          )}
        </header>
        {latest.length ? (
          <div className="notif-list">
            {latest.map((n) => (
              <NotificationItem
                key={n.id}
                n={n}
                onOpen={() => {
                  setOpen(false);
                  void markRead();
                }}
              />
            ))}
          </div>
        ) : (
          <p className="notif-empty">Nenhuma notificação por enquanto.</p>
        )}
        <Link to={perfil} hash="notificacoes" className="notif-all" onClick={() => setOpen(false)}>
          {more > 0 ? `Ver todas (${data.notifications.length})` : "Ver no perfil"}
          <ChevronRight size={14} />
        </Link>
      </PopoverContent>
    </Popover>
  );
}

/** Perfil → Notificações: every notification (the latest 50), plus push settings. */
export function NotificationList() {
  const { data } = useJunta();
  return data.notifications.length ? (
    <div className="notif-list full">
      {data.notifications.map((n) => (
        <NotificationItem key={n.id} n={n} />
      ))}
    </div>
  ) : (
    <Empty title="Sem notificações" />
  );
}
