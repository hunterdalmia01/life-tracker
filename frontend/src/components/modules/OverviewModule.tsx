"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppContext";
import { api } from "@/lib/api";
import { fmtNum, isoLocal, parseIso, prettyDate } from "@/lib/format";
import type { Analytics, ModuleDef, WidgetDef } from "@/lib/types";
import { Bar } from "./shared";

/** Dashboard made only of widgets listed in the config. */
export function OverviewModule({ mod }: { mod: ModuleDef }) {
  const { config } = useApp();
  const { start, end, title } = config.schedule.period;
  const sources = [...new Set(mod.widgets.map((w) => w.module))].filter((k) => config.modules[k]);
  const reqKey = `${start}|${end}|${sources.join(",")}`;
  const [result, setResult] = useState<{ key: string; data: Record<string, Analytics> }>({ key: "", data: {} });
  const loading = result.key !== reqKey;
  const data = result.data;

  useEffect(() => {
    let alive = true;
    Promise.all(sources.map((k) => api<Analytics>(`/api/v1/analytics/${k}?start=${start}&end=${end}`).then((a) => [k, a] as const).catch(() => [k, null] as const)))
      .then((rows) => {
        if (!alive) return;
        setResult({ key: reqKey, data: Object.fromEntries(rows.filter((r) => r[1]) as [string, Analytics][]) });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqKey]);

  const dayNo = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000) + 1;
  // Days elapsed so far in the period (for per-day averages).
  const today = isoLocal(new Date());
  const elapsed = Math.max(1, dayNo(start, today < end ? today : end));

  const fieldOf = (w: WidgetDef) => {
    const m = config.modules[w.module];
    const all = m ? (m.type === "checklist" ? m.sections.flatMap((x) => x.fields) : m.fields) : [];
    return { f: all.find((x) => x.key === w.field), by: all.find((x) => x.key === w.by), title: all.find((x) => x.key === m?.item_title_field) };
  };

  const stats = mod.widgets.filter((w) => w.type === "stat");
  const rest = mod.widgets.filter((w) => w.type !== "stat");

  return (
    <div>
      <header className="pagehead">
        <h1>{mod.title}</h1>
        <p className="note">{mod.description ?? title} · {prettyDate(start)} to {prettyDate(end)}</p>
      </header>
      {loading ? (
        <div className="stack"><div className="skeleton" /><div className="skeleton" /></div>
      ) : (
        <div className="stack">
          {stats.length ? (
            <section className="card">
              <div className="stats">
                {stats.map((w, i) => {
                  const a = data[w.module];
                  const { f } = fieldOf(w);
                  let v = 0;
                  if (a) {
                    if (w.agg === "days_logged") v = a.days_logged;
                    else if (w.agg === "count") v = a.count;
                    else if (w.field) v = (a.totals[w.field] ?? 0) / (w.agg === "avg_per_day" ? elapsed : 1);
                  }
                  const unit = w.agg === "days_logged" || w.agg === "count" ? null : f?.unit;
                  return (
                    <div key={i} className="stat">
                      <span className={"num " + (w.tone === "good" ? "good" : w.tone === "bad" ? "bad" : "")}>{fmtNum(v, unit)}</span>
                      <small>{w.label}</small>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
          <div className="grid2">
            {rest.map((w, i) => {
              const a = data[w.module];
              const { f, by, title: tf } = fieldOf(w);
              if (!a) return null;
              if (w.type === "group_bars" && w.by && w.field) {
                const rows = Object.entries(a.groups[w.by] ?? {}).map(([k, v]) => [k, v[w.field!] ?? 0] as const).sort((x, y) => y[1] - x[1]);
                const total = rows.reduce((t, r) => t + r[1], 0) || 1;
                return (
                  <section key={i} className="card">
                    <h2 className="sectionhead">{w.label}</h2>
                    {rows.length === 0 ? <p className="note">Nothing yet.</p> : null}
                    {rows.map(([k, v]) => (
                      <div key={k} className="barrow">
                        <div className="spread"><b>{k}</b><span>{fmtNum(v, f?.unit)} · {Math.round((v / total) * 100)}%</span></div>
                        <Bar pct={(v / (rows[0][1] || 1)) * 100} good={w.tone === "good"} />
                      </div>
                    ))}
                    {by ? <p className="note" style={{ marginTop: 8 }}>Grouped by {by.label.toLowerCase()}.</p> : null}
                  </section>
                );
              }
              if (w.type === "top_items" && w.field) {
                const top = a.top[w.field] ?? [];
                return (
                  <section key={i} className="card">
                    <h2 className="sectionhead">{w.label}</h2>
                    {top.length === 0 ? <p className="note">Nothing yet.</p> : null}
                    <ul className="items">
                      {top.map((t) => (
                        <li key={t.id} style={{ gridTemplateColumns: "auto minmax(0,1fr)" }}>
                          <span className="num">{fmtNum(Number(t.data[w.field!] ?? 0), f?.unit)}</span>
                          <span>{tf ? String(t.data[tf.key] ?? "") : ""}<small>{prettyDate(t.date)}</small></span>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              }
              if (w.type === "day_table") {
                return (
                  <section key={i} className="card">
                    <h2 className="sectionhead">{w.label}</h2>
                    {a.days.length === 0 ? <p className="note">Nothing yet.</p> : (
                      <div className="tablewrap">
                        <table className="tbl">
                          <thead><tr><th>Date</th><th>{f?.label ?? "Items"}</th></tr></thead>
                          <tbody>
                            {[...a.days].reverse().map((d) => (
                              <tr key={d.date}><td>{prettyDate(d.date)}</td><td className="n">{w.field ? fmtNum(d.sums[w.field] ?? 0, f?.unit) : d.count}</td></tr>
                            ))}
                          </tbody>
                          <tfoot><tr><td>Total</td><td className="n">{w.field ? fmtNum(a.totals[w.field] ?? 0, f?.unit) : a.count}</td></tr></tfoot>
                        </table>
                      </div>
                    )}
                  </section>
                );
              }
              return null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
