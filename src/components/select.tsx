// Drop-in for <select>: same props and <option>/<optgroup> children, but the list opens
// in the app's own style. A real <select> stays inside (hidden) so forms, `required`,
// FormData and onChange keep working exactly as before.
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SelectHTMLAttributes,
} from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";

interface Choice {
  value: string;
  label: string;
  disabled: boolean;
  group: string | null;
  cls: string;
}

function readChoices(select: HTMLSelectElement): Choice[] {
  return Array.from(select.options).map((o) => ({
    value: o.value,
    label: o.text,
    disabled: o.disabled,
    cls: o.className,
    group: o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : null,
  }));
}

export function Select({
  className = "",
  children,
  disabled,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const native = useRef<HTMLSelectElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [labelCls, setLabelCls] = useState("");
  const [current, setCurrent] = useState("");
  const [choices, setChoices] = useState<Choice[]>([]);
  const [active, setActive] = useState(-1);
  const typed = useRef({ text: "", at: 0 });

  // Show whatever the real select holds after every render (controlled or not). It only
  // sets state when the text differs, so it settles after one pass.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = native.current;
    if (!el) return;
    const text = el.selectedOptions[0]?.text ?? "";
    if (text !== label) setLabel(text);
    const cls = el.selectedOptions[0]?.className ?? "";
    if (cls !== labelCls) setLabelCls(cls);
    if (el.value !== current) setCurrent(el.value);
  });

  function show() {
    const el = native.current;
    if (!el || disabled) return;
    const all = readChoices(el);
    setChoices(all);
    setActive(Math.max(0, el.selectedIndex));
    setOpen(true);
  }
  function choose(value: string) {
    const el = native.current;
    setOpen(false);
    if (!el) return;
    if (el.value !== value) {
      // Through the prototype setter so React sees the change and calls onChange.
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(el, value);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setLabel(el.selectedOptions[0]?.text ?? "");
    setCurrent(el.value);
  }
  function move(from: number, step: number) {
    for (let i = 1; i <= choices.length; i++) {
      const next = (from + step * i + choices.length * 2) % choices.length;
      if (!choices[next]?.disabled) return next;
    }
    return from;
  }
  function keys(e: KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => move(a, e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? move(-1, 1) : move(choices.length, -1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const c = choices[active];
      if (c && !c.disabled) choose(c.value);
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (e.key.length === 1) {
      // Type to jump, like a native select.
      const now = Date.now();
      const t = typed.current;
      t.text = (now - t.at < 700 ? t.text : "") + e.key.toLowerCase();
      t.at = now;
      const hit = choices.findIndex((c) => !c.disabled && c.label.toLowerCase().startsWith(t.text));
      if (hit >= 0) setActive(hit);
    }
  }
  useLayoutEffect(() => {
    if (open)
      list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  let lastGroup: string | null = null;
  return (
    <span className={`ui-select ${className}`}>
      <Popover.Root modal open={open} onOpenChange={(o) => (o ? show() : setOpen(false))}>
        <Popover.Trigger asChild>
          {/* First in the label, so clicking a field's label opens the list. */}
          <button
            type="button"
            className="ui-select-trigger"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-label={props["aria-label"]}
            disabled={disabled}
            onKeyDown={keys}
          >
            <span className={labelCls}>{label || " "}</span>
            <ChevronDown aria-hidden="true" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="ui-select-menu"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onKeyDown={keys}
          >
            <ul ref={list} role="listbox">
              {choices.map((c, i) => {
                const header = c.group !== lastGroup && c.group ? c.group : null;
                lastGroup = c.group;
                return (
                  <li key={`${c.value}-${i}`} role="presentation">
                    {header && <div className="ui-select-group">{header}</div>}
                    <div
                      role="option"
                      data-index={i}
                      aria-selected={c.value === current}
                      aria-disabled={c.disabled || undefined}
                      className={`ui-select-option${i === active ? " active" : ""}${c.value === current ? " selected" : ""}`}
                      onMouseEnter={() => !c.disabled && setActive(i)}
                      onClick={() => !c.disabled && choose(c.value)}
                    >
                      <span className={c.cls}>{c.label}</span>
                      {c.value === current && <Check aria-hidden="true" />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <select
        ref={native}
        {...props}
        disabled={disabled}
        className="ui-select-native"
        tabIndex={-1}
        aria-hidden="true"
      >
        {children}
      </select>
    </span>
  );
}
