// Loading in the app's identity: the diakon6 "6" in its graphite tile, with a ring that turns.
import { useEffect, useRef, useState } from "react";
import { useIsFetching, useIsMutating, useQueryClient } from "@tanstack/react-query";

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
/** Pull down at the top of the page to reload its data. `onRefresh` reloads what queries don't hold. */
export function PullToRefresh({ onRefresh }: { onRefresh?: () => Promise<unknown> } = {}) {
  const queryClient = useQueryClient();
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!("ontouchstart" in window)) return;
    let startY: number | null = null;
    let pulling = false;
    const set = (v: number) => {
      pullRef.current = v;
      setPull(v);
    };
    const blocked = (target: EventTarget | null) =>
      busyRef.current ||
      window.scrollY > 0 ||
      // Not while a dialog, sheet or menu is open.
      Boolean(document.querySelector('[role="dialog"], [data-vaul-drawer], [role="listbox"]')) ||
      // Not from the navigation, buttons and links (a tap must stay a tap), nor from
      // things that scroll or take text.
      (target instanceof Element &&
        Boolean(
          target.closest(
            ".bottom-nav, .topbar, .system-bar, a, button, input, select, textarea, label, .rgrid-scroll, [data-no-pull]",
          ),
        ));
    // touchmove is only watched during a possible pull, so normal scrolling stays smooth.
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      const dy = (e.touches[0]?.clientY ?? startY) - startY;
      if (!pulling) {
        // A small dead zone: shaky taps are never taken for a pull.
        if (dy < 12 || window.scrollY > 0) {
          if (dy < -4) stop();
          return;
        }
        pulling = true;
      }
      if (e.cancelable) e.preventDefault();
      // Resistance: the further you pull, the slower it follows.
      set(Math.min(MAX, Math.max(0, (dy - 12) * 0.5)));
    };
    const stop = () => {
      startY = null;
      pulling = false;
      window.removeEventListener("touchmove", move);
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || blocked(e.target)) return;
      startY = e.touches[0]?.clientY ?? null;
      pulling = false;
      window.addEventListener("touchmove", move, { passive: false });
    };
    const end = async () => {
      const go = pulling && pullRef.current >= THRESHOLD;
      const wasPulling = pulling;
      stop();
      if (!go) {
        if (wasPulling || pullRef.current) set(0);
        return;
      }
      busyRef.current = true;
      setRefreshing(true);
      // The pull already shows its own spinner: hide the "Atualizando…" pill meanwhile.
      document.documentElement.dataset["pulling"] = "1";
      set(THRESHOLD * 0.75);
      try {
        await Promise.all([
          queryClient.refetchQueries({ type: "active" }),
          refreshRef.current?.(),
          new Promise((r) => setTimeout(r, 500)),
        ]);
      } finally {
        busyRef.current = false;
        setRefreshing(false);
        delete document.documentElement.dataset["pulling"];
        set(0);
      }
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      stop();
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [queryClient]);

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
