"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppContext";
import { api, errorText } from "@/lib/api";
import { fmtNum, prettyDate } from "@/lib/format";
import type { Analytics, DayPlan, FieldDef, LogItem, ModuleDef } from "@/lib/types";
import { Bar, DateBar, FieldInput, optionsFor } from "./shared";
import s from "./modules.module.css";

type Data = Record<string, unknown>;

function initialForm(fields: FieldDef[]): Data {
  const d: Data = {};
  for (const f of fields) if (f.default !== null && f.default !== undefined) d[f.key] = f.default;
  return d;
}

function show(f: FieldDef | undefined, v: unknown): string {
  if (v === undefined || v === null || v === "") return "";
  if (!f) return String(v);
  if (f.type === "number" || f.type === "money") return fmtNum(Number(v), f.unit);
  if (f.type === "checkbox") return v ? f.label : "";
  return String(v);
}

/** Handles both "log" modules (money, food) and "workout" modules (gym, with the day's plan). */
export function LogModule({ mod }: { mod: ModuleDef }) {
  const { config, date, setDate } = useApp();
  const period = config.schedule.period;
  const fields = mod.fields;
  const byKey = useMemo(() => Object.fromEntries(fields.map((f) => [f.key, f])), [fields]);
  const numeric = fields.filter((f) => f.type === "number" || f.type === "money");
  const primary = numeric[0];
  const titleField = mod.item_title_field ? byKey[mod.item_title_field] : fields[0];

  const [items, setItems] = useState<LogItem[]>([]);
  const [form, setForm] = useState<Data>(() => initialForm(fields));
  const [stats, setStats] = useState<Analytics | null>(null);
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [statsTick, setStatsTick] = useState(0);
  const loadStats = useCallback(() => setStatsTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    api<LogItem[]>(`/api/v1/modules/${mod.key}/items?start=${date}&end=${date}`)
      .then((r) => alive && (setItems(r), setError("")))
      .catch((e) => alive && setError(errorText(e)));
    if (mod.type === "workout") api<DayPlan>(`/api/v1/plan/${date}`).then((p) => alive && setPlan(p)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [date, mod.key, mod.type]);

  useEffect(() => {
    let alive = true;
    api<Analytics>(`/api/v1/analytics/${mod.key}?start=${period.start}&end=${period.end}`)
      .then((a) => alive && setStats(a))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [mod.key, period.start, period.end, statsTick]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const clean = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== null && v !== "" && v !== undefined));
      const it = await api<LogItem>(`/api/v1/modules/${mod.key}/items`, { method: "POST", body: { date, data: clean } });
      setItems((xs) => [...xs, it]);
      // Keep dropdown choices (meal, category, exercise) for quick repeat entries; clear the rest.
      setForm((f) => {
        const next: Data = { ...initialForm(fields) };
        for (const fd of fields) if (fd.type === "select" && f[fd.key]) next[fd.key] = f[fd.key];
        return next;
      });
      loadStats();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const prev = items;
    setItems((xs) => xs.filter((x) => x.id !== id));
    try {
      await api(`/api/v1/modules/${mod.key}/items/${id}`, { method: "DELETE" });
      loadStats();
    } catch (err) {
      setItems(prev);
      setError(errorText(err));
    }
  }

  // Group the day's items, keeping the option order from the config.
  const groups = useMemo(() => {
    const g = mod.group_by ? byKey[mod.group_by] : undefined;
    if (!g) return [{ label: "", items }];
    const order = optionsFor(config, g).flatMap((x) => x.items);
    const labels = [...new Set([...order, ...items.map((i) => String(i.data[g.key] ?? ""))])];
    return labels.map((l) => ({ label: l, items: items.filter((i) => String(i.data[g.key] ?? "") === l) })).filter((x) => x.items.length);
  }, [items, mod.group_by, byKey, config]);

  const dayTotals = Object.fromEntries(numeric.map((f) => [f.key, items.reduce((t, i) => t + (Number(i.data[f.key]) || 0), 0)]));
  const dayGoals = mod.goals.filter((g) => g.period === "day" && g.value);
  const rangeGoals = mod.goals.filter((g) => g.period === "range" && g.value);
  const barField = titleField?.type === "select" ? titleField : mod.group_by ? byKey[mod.group_by] : undefined;
  const sumBars = primary?.type === "money";

  const exerciseField = fields.find((f) => f.type === "select" && f.key === mod.item_title_field);
  // The plan's set count goes into whichever other dropdown offers that number (e.g. "Sets").
  const setsFieldFor = (n: number) =>
    fields.find((f) => f.type === "select" && f !== exerciseField && optionsFor(config, f).some((g) => g.items.includes(String(n))));
  const logged = (name: string) => items.some((i) => i.data[exerciseField?.key ?? ""] === name);
  const pick = (name: string, sets: number) => {
    if (!exerciseField) return;
    const sf = setsFieldFor(sets);
    setForm((f) => ({ ...f, [exerciseField.key]: name, ...(sf ? { [sf.key]: String(sets) } : {}) }));
    document.getElementById("log-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div>
      <header className="pagehead">
        <h1>{mod.title}</h1>
        {mod.description ? <p className="note">{mod.description}</p> : null}
      </header>
      <DateBar />
      <div className="grid2">
        <section className={"card stack " + s.bib} aria-labelledby="log-title">
          <h2 id="log-title" className="sectionhead">{mod.title} · {prettyDate(date)}</h2>
          <form id="log-form" className={s.form} onSubmit={add} noValidate>
            {fields.map((f) =>
              f.type === "checkbox" ? (
                <div key={f.key} className={s.wide}>
                  <FieldInput f={f} value={form[f.key]} onChange={(v) => setForm((x) => ({ ...x, [f.key]: v }))} />
                </div>
              ) : (
                <label key={f.key} className={"label " + (f.type === "text" || f.type === "textarea" || f === titleField ? s.wide : "")}>
                  {f.label}{f.unit ? ` (${f.unit})` : ""}{f.required ? "" : " · optional"}
                  <FieldInput f={f} value={form[f.key]} onChange={(v) => setForm((x) => ({ ...x, [f.key]: v }))} />
                </label>
              ),
            )}
            <button className={"btn primary " + s.wide} type="submit" disabled={busy}>{busy ? "Adding…" : `Add to ${prettyDate(date)}`}</button>
          </form>
          {error ? <p className="error" role="alert">{error}</p> : null}

          {numeric.length ? (
            <div className="stats">
              {numeric.slice(0, 4).map((f) => {
                const goal = dayGoals.find((g) => g.field === f.key);
                return (
                  <div key={f.key} className="stat">
                    <span className="num">{fmtNum(dayTotals[f.key] ?? 0, f.unit)}</span>
                    <small>{f.label}{goal ? ` of ${fmtNum(goal.value ?? 0, f.unit)}` : ""}</small>
                    {goal ? <Bar pct={((dayTotals[f.key] ?? 0) / (goal.value || 1)) * 100} good={goal.direction === "at_least"} /> : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {items.length === 0 ? <p className="note">Nothing logged on this day yet.</p> : null}
          {groups.map((g) => (
            <div key={g.label || "all"} className={s.group}>
              {g.label ? (
                <h4>
                  <span>{g.label}</span>
                  {primary ? <span>{fmtNum(g.items.reduce((t, i) => t + (Number(i.data[primary.key]) || 0), 0), primary.unit)}</span> : null}
                </h4>
              ) : null}
              <ul className="items">
                {g.items.map((i) => {
                  const detail = fields
                    .filter((f) => f !== primary && f !== titleField && f.key !== mod.group_by)
                    .map((f) => show(f, i.data[f.key]) && (f.type === "select" || f.type === "number" ? `${f.label}: ${show(f, i.data[f.key])}` : show(f, i.data[f.key])))
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={i.id}>
                      <span className="num">{primary ? show(primary, i.data[primary.key]) || "–" : "•"}</span>
                      <span>{show(titleField, i.data[titleField?.key ?? ""])}{detail ? <small>{detail}</small> : null}</span>
                      <button className="btn icon small" aria-label="Delete item" onClick={() => remove(i.id)}>×</button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>

        <div className="stack">
          {mod.type === "workout" ? (
            <section className="card stack" aria-labelledby="plan-title">
              <h2 id="plan-title" className="sectionhead">{plan?.gym ? `Today's plan: ${plan.gym.title}` : "Today's plan"}</h2>
              {plan?.gym ? (
                <>
                  <p className="note">
                    {[plan.gym.focus, plan.gym.phase ? `${plan.gym.phase.label}${plan.gym.phase.rir ? ` · leave ${plan.gym.phase.rir} reps in reserve` : ""}` : null, plan.gym.note]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="note">Tap an exercise to fill the form.</p>
                  <ul className={s.plan}>
                    {[...plan.gym.exercises, ...plan.gym.core].map((e) => (
                      <li key={e.name}>
                        <button type="button" onClick={() => pick(e.name, e.sets)}>
                          <span>{e.name}</span>
                          <span className={s.tgt}>{e.sets} × {e.reps}</span>
                          <span className={s.done}>{logged(e.name) ? "✓" : ""}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {plan.gym.cardio_min ? <p className="note">Then {plan.gym.cardio_min} min easy cardio.</p> : null}
                </>
              ) : (
                <p className="note">No session planned for this day. Set your weekly schedule in Customize.</p>
              )}
            </section>
          ) : null}

          <section className="card stack" aria-labelledby="sum-title">
            <h2 id="sum-title" className="sectionhead">{period.title}: summary</h2>
            {stats ? (
              <>
                <div className="stats">
                  {numeric.slice(0, 3).map((f) => (
                    <div key={f.key} className="stat">
                      <span className="num">{fmtNum(stats.totals[f.key] ?? 0, f.unit)}</span>
                      <small>Total {f.label.toLowerCase()}</small>
                    </div>
                  ))}
                  <div className="stat"><span className="num">{stats.days_logged}</span><small>Days logged</small></div>
                </div>
                {rangeGoals.map((g) => {
                  const f = byKey[g.field];
                  const done = stats.totals[g.field] ?? 0;
                  const left = (g.value ?? 0) - done;
                  return (
                    <div key={g.key} className="barrow">
                      <div className="spread">
                        <b>{g.label}</b>
                        <span className={g.direction === "at_most" ? (left >= 0 ? "good" : "bad") : left <= 0 ? "good" : ""}>
                          {g.direction === "at_most"
                            ? left >= 0 ? `${fmtNum(left, f?.unit)} left` : `${fmtNum(-left, f?.unit)} over`
                            : left <= 0 ? "Reached" : `${fmtNum(left, f?.unit)} to go`}
                        </span>
                      </div>
                      <Bar pct={(done / (g.value || 1)) * 100} good={g.direction === "at_least"} />
                    </div>
                  );
                })}
                {barField && stats.groups[barField.key] ? (
                  <div>
                    <h3 className="sectionhead" style={{ fontSize: 16 }}>{sumBars ? `By ${barField.label.toLowerCase()}` : `Most logged ${barField.label.toLowerCase()}`}</h3>
                    {Object.entries(stats.groups[barField.key])
                      .map(([k, v]) => [k, sumBars && primary ? v[primary.key] ?? 0 : v._count ?? 0] as const)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 10)
                      .map(([k, v], _i, arr) => (
                        <div key={k} className="barrow">
                          <div className="spread">
                            <b>{k}</b>
                            <span>{sumBars && primary ? fmtNum(v, primary.unit) : `${v}×`}</span>
                          </div>
                          <Bar pct={(v / (arr[0][1] || 1)) * 100} />
                        </div>
                      ))}
                  </div>
                ) : null}
                {stats.days.length ? (
                  <div className="tablewrap">
                    <table className="tbl">
                      <thead>
                        <tr><th>Date</th>{numeric.slice(0, 3).map((f) => <th key={f.key}>{f.label}</th>)}<th>Items</th></tr>
                      </thead>
                      <tbody>
                        {[...stats.days].reverse().map((d) => (
                          <tr key={d.date} className={"pick" + (d.date === date ? " cur" : "")} onClick={() => setDate(d.date)}>
                            <td>{prettyDate(d.date)}</td>
                            {numeric.slice(0, 3).map((f) => <td key={f.key} className="n">{fmtNum(d.sums[f.key] ?? 0, f.unit)}</td>)}
                            <td className="n">{d.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="skeleton" />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
