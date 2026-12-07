import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export interface OrbitPoint {
  title: ReactNode;
  sub?: ReactNode;
  /** "mine" marks what the signed-in person serves in. */
  tone?: "danger" | "warn" | "info" | "mine" | undefined;
  /** Label/value lines shown in full under the title (e.g. each role and who serves). */
  rows?: { label: string; value: string; vacant?: boolean; alert?: boolean }[] | undefined;
  /** A small label at the end of the row, e.g. "Você". */
  tag?: string | undefined;
  onClick?: (() => void) | undefined;
}
export interface OrbitAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  primary?: boolean;
}
export interface OrbitItem {
  id: string;
  label: string;
  /** A shorter label for the tile and the step index. */
  short?: string | undefined;
  icon: ReactNode;
  /** One of the icon-* color classes (orange, blue, rose…). */
  tone: string;
  badge?: number | undefined;
  /** One line under the big title. */
  lead: string;
  points: OrbitPoint[];
  /** Shown when there are no points. */
  empty?: string;
  facts: { label: string; value: ReactNode }[];
  actions: OrbitAction[];
  /** The big number on the lifted card, and what it counts. */
  preview: { value: ReactNode; caption: string };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A dark stage: the details of the chosen item on the left (big title, points,
 * facts, step index) and, on the right, the items orbiting the diakon6 symbol,
 * with the chosen one lifted above it as a glowing card.
 */
export function OrbitStage({
  items,
  label,
  autoplay = 0,
  initial,
}: {
  items: OrbitItem[];
  /** The eyebrow and accessible name. */
  label: string;
  /** Seconds on each item before moving to the next; 0 to stay put. */
  autoplay?: number;
  initial?: string | undefined;
}) {
  const [selected, setSelected] = useState(initial ?? items[0]?.id ?? "");
  const index = Math.max(
    0,
    items.findIndex((i) => i.id === selected),
  );
  const current = items[index];
  const visual = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The orbit: an ellipse around the symbol, nearer tiles larger and in front.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let angle = 0;
    let last = performance.now();
    let frame = 0;
    const place = (now: number) => {
      const box = visual.current;
      if (!box) return;
      const paused = box.matches(":hover, :focus-within") || reduce;
      if (!paused) angle += ((now - last) / 1000) * 0.22;
      last = now;
      const w = box.clientWidth;
      const rx = Math.min(210, w * 0.4);
      const ry = rx * 0.3;
      tiles.current.forEach((el, i) => {
        if (!el) return;
        const a = angle + (i / items.length) * Math.PI * 2;
        const depth = (Math.sin(a) + 1) / 2;
        el.style.transform = `translate(-50%, -50%) translate(${Math.cos(a) * rx}px, ${
          Math.sin(a) * ry
        }px) scale(${0.72 + depth * 0.36})`;
        el.style.zIndex = String(depth > 0.5 ? 6 : 2);
        el.style.setProperty("--depth", depth.toFixed(3));
      });
      if (!reduce) frame = requestAnimationFrame(place);
    };
    frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [items.length]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  if (!current) return null;
  const go = (i: number) => setSelected(items[(i + items.length) % items.length]!.id);
  // Hover picks after a short pause, so crossing a tile on the way does not.
  const hover = (id: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSelected(id), 180);
  };
  const unhover = () => {
    if (timer.current) clearTimeout(timer.current);
  };

  return (
    <section
      className="orbit-stage"
      aria-label={label}
      style={{ "--autoplay": `${autoplay}s` } as CSSProperties}
    >
      <div className="orbit-copy" key={current.id}>
        <div className="orbit-eyebrow">
          {label}
          <span className="orbit-count">
            <b>{pad(index + 1)}</b> / {pad(items.length)}
          </span>
        </div>
        <h2 className="orbit-title">{current.label}</h2>
        <p className="orbit-lead">{current.lead}</p>
        {current.points.length ? (
          <ul
            className="orbit-points"
            style={{ "--rows": Math.ceil(current.points.length / 2) } as CSSProperties}
          >
            {current.points.map((p, i) => (
              <li key={i} className={p.tone ?? ""} style={{ animationDelay: `${120 + i * 45}ms` }}>
                {p.onClick ? (
                  <button type="button" onClick={p.onClick}>
                    <strong>
                      <span className="orbit-pt">{p.title}</span>
                      {p.tag && <em className="orbit-tag">{p.tag}</em>}
                    </strong>
                    {p.sub && <small>{p.sub}</small>}
                    {p.rows && (
                      <span className="orbit-rows">
                        {p.rows.map((r) => (
                          <span
                            key={r.label}
                            className={r.vacant ? "vacant" : r.alert ? "alert" : ""}
                          >
                            <em>{r.label.replaceAll("/", "/\u200b")}</em>
                            {r.value}
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                ) : (
                  <span>
                    <strong>
                      <span className="orbit-pt">{p.title}</span>
                      {p.tag && <em className="orbit-tag">{p.tag}</em>}
                    </strong>
                    {p.sub && <small>{p.sub}</small>}
                    {p.rows && (
                      <span className="orbit-rows">
                        {p.rows.map((r) => (
                          <span
                            key={r.label}
                            className={r.vacant ? "vacant" : r.alert ? "alert" : ""}
                          >
                            <em>{r.label.replaceAll("/", "/\u200b")}</em>
                            {r.value}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="orbit-empty">{current.empty}</p>
        )}
        <div className="orbit-bottom">
          <dl className="orbit-facts">
            {current.facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          <div className="orbit-actions">
            {current.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                className={a.primary ? "primary" : ""}
                onClick={a.onClick}
              >
                {a.icon}
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="orbit-visual" ref={visual}>
        <span className="orbit-rays" aria-hidden="true" />
        <span className="orbit-floor" aria-hidden="true" />
        <span className="orbit-beam" aria-hidden="true" />
        <div className="orbit-lift" key={current.id} aria-hidden="true">
          <span className={`orbit-lift-icon icon-${current.tone}`}>{current.icon}</span>
          <span className="orbit-lift-label">{current.short ?? current.label}</span>
          <strong>{current.preview.value}</strong>
          <small>{current.preview.caption}</small>
        </div>
        <div className="orbit-core" aria-hidden="true">
          <span className="brand-symbol-mark" />
        </div>
        <div className="orbit-tiles" role="tablist" aria-label={label}>
          {items.map((item, i) => (
            <button
              key={item.id}
              ref={(el) => {
                tiles.current[i] = el;
              }}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={item.label}
              title={item.label}
              className={`orbit-tile icon-${item.tone} ${i === index ? "active" : ""}`}
              onClick={() => setSelected(item.id)}
              onFocus={() => setSelected(item.id)}
              onMouseEnter={() => hover(item.id)}
              onMouseLeave={unhover}
            >
              {item.icon}
              {item.badge ? <span className="orbit-badge">{item.badge}</span> : null}
            </button>
          ))}
        </div>
      </div>

      <nav className="orbit-steps" aria-label={`${label}: escolha uma área`}>
        <div className="orbit-step-list">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              className={`orbit-step ${i === index ? "active" : ""}`}
              aria-current={i === index}
              onClick={() => setSelected(item.id)}
            >
              <span className={`orbit-step-icon icon-${item.tone}`}>{item.icon}</span>
              <span className="orbit-step-text">
                <span className="orbit-step-n">{pad(i + 1)}</span>
                <span className="orbit-step-label">{item.short ?? item.label}</span>
              </span>
              {item.badge ? <span className="orbit-step-badge">{item.badge}</span> : null}
              <span className="orbit-step-track">
                {i === index && autoplay > 0 && (
                  <span key={current.id} onAnimationEnd={() => go(index + 1)} />
                )}
              </span>
            </button>
          ))}
        </div>
        <div className="orbit-arrows">
          <button type="button" aria-label="Anterior" onClick={() => go(index - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Próximo" onClick={() => go(index + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </nav>
    </section>
  );
}
