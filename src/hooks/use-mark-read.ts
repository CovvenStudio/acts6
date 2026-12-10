import { useJunta } from "@/components/junta-context";
import { readNotifications } from "@/lib/junta.functions";

/** Marks every notification as read (no toast: it happens as a side effect of looking). */
export function useMarkRead() {
  const { data, act } = useJunta();
  const unread = data.notifications.filter((n) => !n.read).length;
  return {
    unread,
    markRead: (message = "") =>
      unread
        ? act(
            () => readNotifications(),
            message,
            (d) => ({ ...d, notifications: d.notifications.map((n) => ({ ...n, read: true })) }),
          )
        : Promise.resolve(true),
  };
}
