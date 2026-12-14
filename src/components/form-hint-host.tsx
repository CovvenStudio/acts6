import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { onFormHint, showFormHint, validationText } from "@/lib/form-hint";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The nearest box the person can see (hidden inputs behind custom controls point at those). */
function visibleAnchor(el: Element): Element {
  let node: Element | null = el;
  while (node && node !== document.body) {
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(node).visibility !== "hidden") return node;
    node = node.parentElement;
  }
  return el;
}

/** Replaces the browser's validation bubbles with one in the app's style. */
export function FormHintHost() {
  const [hint, setHint] = useState<{ anchor: Element; message: string; key: number } | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const shownAt = useRef(0);

  useEffect(() => {
    const off = onFormHint((target, message) => {
      const anchor = visibleAnchor(target);
      anchor.scrollIntoView({ block: "nearest", behavior: "smooth" });
      if (target instanceof HTMLElement && target.getBoundingClientRect().width > 0)
        target.focus({ preventScroll: true });
      else (anchor.querySelector("button, input, [tabindex]") as HTMLElement | null)?.focus();
      shownAt.current = Date.now();
      setHint({ anchor, message, key: shownAt.current });
    });
    // One bubble per submit: the first invalid field wins, the others stay quiet.
    let lastForm: HTMLFormElement | null = null;
    let lastAt = 0;
    const onInvalid = (e: Event) => {
      const el = e.target as Field;
      e.preventDefault();
      const now = Date.now();
      if (el.form && el.form === lastForm && now - lastAt < 300) return;
      lastForm = el.form;
      lastAt = now;
      showFormHint(el, validationText(el));
    };
    document.addEventListener("invalid", onInvalid, true);
    return () => {
      off();
      document.removeEventListener("invalid", onInvalid, true);
    };
  }, []);

  // Follow the field while it is shown; hide on typing, after a while, or when it goes away.
  useEffect(() => {
    if (!hint) return;
    let frame = 0;
    const place = () => {
      if (!hint.anchor.isConnected) {
        setHint(null);
        return;
      }
      const r = hint.anchor.getBoundingClientRect();
      const above = r.bottom + 56 > window.innerHeight;
      setPos({
        top: above ? r.top - 8 : r.bottom + 8,
        left: Math.max(12, Math.min(r.left, window.innerWidth - 292)),
        above,
      });
      frame = requestAnimationFrame(place);
    };
    place();
    const hide = () => {
      if (Date.now() - shownAt.current > 150) setHint(null);
    };
    const timer = setTimeout(() => setHint(null), 5000);
    document.addEventListener("input", hide, true);
    document.addEventListener("change", hide, true);
    document.addEventListener("pointerdown", hide, true);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      document.removeEventListener("input", hide, true);
      document.removeEventListener("change", hide, true);
      document.removeEventListener("pointerdown", hide, true);
    };
  }, [hint]);

  if (!hint || !pos) return null;
  return (
    <div
      key={hint.key}
      role="alert"
      className={`form-hint${pos.above ? " above" : ""}`}
      style={{ top: pos.top, left: pos.left }}
    >
      <AlertCircle size={15} />
      {hint.message}
    </div>
  );
}
