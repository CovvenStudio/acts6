import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export interface OrbitItem {
  id: string;
  label: string;
  /** A shorter label for the tile, when the full one is long. */
  short?: string | undefined;
  icon: ReactNode;
  /** One of the icon-* color classes (orange, blue, rose…). */
  tone: string;
  badge?: number | undefined;
  /** A short line under the label in the stage caption. */
  hint?: string | undefined;
  content: ReactNode;
}

/**
 * The diakon6 symbol with items orbiting it; choosing an item (hover, focus or
 * click) opens its details beside the orbit.
 */
export function OrbitStage({
  items,
  label,
  initial,
}: {
  items: OrbitItem[];
  /** Accessible name of the group. */
  label: string;
  initial?: string | undefined;
}) {
  const [selected, setSelected] = useState(initial ?? items[0]?.id ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const current = items.find((i) => i.id === selected) ?? items[0];
  if (!current) return null;

  // Hover selects after a short pause, so crossing a tile on the way does not.
  const hover = (id: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSelected(id), 160);
  };
  const leave = () => {
    if (timer.current) clearTimeout(timer.current);
  };

  return (
    <section className="orbit-stage" aria-label={label}>
      <div className="orbit-space" style={{ "--n": items.length } as CSSProperties}>
        <span className="orbit-ring-line r1" aria-hidden="true" />
        <span className="orbit-ring-line r2" aria-hidden="true" />
        <span className="orbit-glow" aria-hidden="true" />
        <div className="orbit-core" aria-hidden="true">
          <span className="brand-symbol-mark" />
        </div>
        <div className="orbit-ring" role="tablist" aria-label={label}>
          {items.map((item, i) => (
            <div
              key={item.id}
              className="orbit-slot"
              style={{ "--a": `${-90 + (i * 360) / items.length}deg` } as CSSProperties}
            >
              <div className="orbit-upright">
                <button
                  type="button"
                  role="tab"
                  aria-selected={item.id === current.id}
                  className={`orbit-tile ${item.id === current.id ? "active" : ""}`}
                  onClick={() => setSelected(item.id)}
                  onFocus={() => setSelected(item.id)}
                  onMouseEnter={() => hover(item.id)}
                  onMouseLeave={leave}
                  aria-label={item.label}
                >
                  <span className={`orbit-icon icon-${item.tone}`}>{item.icon}</span>
                  {item.badge ? <span className="orbit-badge">{item.badge}</span> : null}
                  <span className="orbit-label">{item.short ?? item.label}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="orbit-caption" aria-live="polite">
          <strong>{current.label}</strong>
          {current.hint && <small>{current.hint}</small>}
        </div>
      </div>
      <div className="orbit-panel" role="tabpanel" key={current.id}>
        {current.content}
      </div>
    </section>
  );
}
