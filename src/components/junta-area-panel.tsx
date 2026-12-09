import { useState, type CSSProperties, type ReactNode } from "react";

export interface AreaPoint {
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
export interface AreaAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  primary?: boolean;
}
export interface AreaItem {
  id: string;
  label: string;
  /** A shorter label for the tab. */
  short?: string | undefined;
  icon: ReactNode;
  badge?: number | undefined;
  /** One line under the title. */
  lead: string;
  points: AreaPoint[];
  /** Shown when there are no points. */
  empty?: string;
  facts: { label: string; value: ReactNode }[];
  actions: AreaAction[];
}

/** A quiet card: one tab per area on top, the chosen area's list below. */
export function AreaPanel({
  items,
  label,
  initial,
}: {
  items: AreaItem[];
  label: string;
  initial?: string | undefined;
}) {
  const [selected, setSelected] = useState(initial ?? items[0]?.id ?? "");
  const current = items.find((i) => i.id === selected) ?? items[0];
  if (!current) return null;

  return (
    <section className="area-panel" aria-label={label}>
      <div className="area-tabs" role="tablist" aria-label={label}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === current.id}
            className={`area-tab ${item.id === current.id ? "active" : ""}`}
            onClick={() => setSelected(item.id)}
          >
            <span className="area-tab-icon">{item.icon}</span>
            <span className="area-tab-label">{item.short ?? item.label}</span>
            {item.badge ? <span className="area-tab-badge">{item.badge}</span> : null}
          </button>
        ))}
      </div>

      <div className="area-body" role="tabpanel" key={current.id}>
        <div className="area-head">
          <div className="min-w-0">
            <h2>{current.label}</h2>
            <p>{current.lead}</p>
          </div>
          <div className="area-actions">
            {current.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                className={a.primary ? "primary" : ""}
                onClick={a.onClick}
              >
                {a.label}
                {a.icon}
              </button>
            ))}
          </div>
        </div>

        {current.points.length ? (
          <ul
            className="area-points"
            style={{ "--rows": Math.ceil(current.points.length / 2) } as CSSProperties}
          >
            {current.points.map((p, i) => {
              const inner = (
                <>
                  <strong>
                    <span className="area-pt">{p.title}</span>
                    {p.tag && <em className="area-tag">{p.tag}</em>}
                  </strong>
                  {p.sub && <small>{p.sub}</small>}
                  {p.rows && (
                    <span className="area-rows">
                      {p.rows.map((r) => (
                        <span
                          key={r.label}
                          className={r.vacant ? "vacant" : r.alert ? "alert" : ""}
                        >
                          <em>{r.label.replaceAll("/", "/​")}</em>
                          {r.value}
                        </span>
                      ))}
                    </span>
                  )}
                </>
              );
              return (
                <li key={i} className={p.tone ?? ""}>
                  {p.onClick ? (
                    <button type="button" onClick={p.onClick}>
                      {inner}
                    </button>
                  ) : (
                    <span>{inner}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="area-empty">{current.empty}</p>
        )}

        {current.facts.length > 0 && (
          <dl className="area-facts">
            {current.facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
