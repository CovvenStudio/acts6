// Loading in the app's identity: the diakon6 "6" in its graphite tile, with a ring that turns.
import { useEffect, useRef, useState } from "react";
import { useIsFetching, useIsMutating, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

/** The logo tile with a turning ring. `progress` (0–1) draws the ring instead of spinning. */
export function LogoSpinner({
  size = 44,
  progress,
  className = "",
}: {
  size?: number;
  progress?: number;
  className?: string;
}) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const still = progress !== undefined;
  return (
    <span
      className={`logo-spinner ${still ? "still" : ""} ${className}`}
      style={{ width: size, height: size }}
      role={still ? undefined : "status"}
      aria-label={still ? undefined : "Carregando"}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ls-track" cx="50" cy="50" r={r} />
        <circle
          className="ls-arc"
          cx="50"
          cy="50"
          r={r}
          strokeDasharray={circ}
          strokeDashoffset={still ? circ * (1 - Math.min(1, progress)) : circ * 0.72}
        />
      </svg>
      <span className="ls-tile">
        <span className="brand-symbol-mark" />
      </span>
    </span>
  );
}

/** Inside a button while it works: the small logo spinner and the text ("Salvando…"). */
export function Busy({ children }: { children: string }) {
  return (
    <span className="busy-label">
      <LogoSpinner size={16} />
      {children}
    </span>
  );
}

/** A whole page (or section) waiting for its data. */
export function PageLoader({ label = "Carregando…" }: { label?: string }) {
  return (
    <div className="page-loader">
      <LogoSpinner size={56} />
      <span>{label}</span>
    </div>
  );
}

/** A small pill at the top while data is being saved or refreshed. */
export function FetchIndicator() {
  const fetching = useIsFetching();
  const mutating = useIsMutating();
  const busy = fetching + mutating > 0;
  // Only after a short wait, so quick refreshes don't flash.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!busy) {
      setShown(false);
      return;
    }
    const t = setTimeout(() => setShown(true), 350);
    return () => clearTimeout(t);
  }, [busy]);
  return (
    <div className={`fetch-pill ${shown ? "on" : ""}`} aria-hidden={!shown}>
      <LogoSpinner size={20} />
      Atualizando…
    </div>
  );
}

const THRESHOLD = 72;
const MAX = 110;

/**
 * Pull down at the top of the page to reload the data (touch screens), like a
 * native app: needed on iOS when the app is installed on the Home Screen.
 */
export function PullToRefresh() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!("ontouchstart" in window)) return;
    let startY: number | null = null;
    const set = (v: number) => {
      pullRef.current = v;
      setPull(v);
    };
    const blocked = (target: EventTarget | null) =>
      busyRef.current ||
      // Not while a dialog, sheet or menu is open, nor inside something that scrolls itself.
      Boolean(document.querySelector('[role="dialog"], [data-vaul-drawer], [role="listbox"]')) ||
      (target instanceof Element &&
        Boolean(target.closest("textarea, .rgrid-scroll, [data-no-pull]")));
    const start = (e: TouchEvent) => {
      startY = window.scrollY <= 0 && !blocked(e.target) ? (e.touches[0]?.clientY ?? null) : null;
    };
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      const dy = (e.touches[0]?.clientY ?? startY) - startY;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) set(0);
        return;
      }
      // Resistance: the further you pull, the slower it follows.
      set(Math.min(MAX, dy * 0.5));
      if (e.cancelable) e.preventDefault();
    };
    const end = async () => {
      const go = pullRef.current >= THRESHOLD;
      startY = null;
      if (!go) {
        set(0);
        return;
      }
      busyRef.current = true;
      setRefreshing(true);
      set(THRESHOLD * 0.75);
      try {
        await Promise.all([
          queryClient.refetchQueries({ type: "active" }),
          router.invalidate(),
          new Promise((r) => setTimeout(r, 600)),
        ]);
      } finally {
        busyRef.current = false;
        setRefreshing(false);
        set(0);
      }
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [queryClient, router]);

  const visible = pull > 4 || refreshing;
  return (
    <div
      className={`ptr ${visible ? "on" : ""} ${pull === 0 && !refreshing ? "rest" : ""}`}
      style={{ transform: `translate(-50%, ${pull - 56}px)` }}
      aria-live="polite"
    >
      <LogoSpinner size={38} {...(refreshing ? {} : { progress: pull / THRESHOLD })} />
      <span className="sr-only">{refreshing ? "Atualizando" : ""}</span>
    </div>
  );
}
