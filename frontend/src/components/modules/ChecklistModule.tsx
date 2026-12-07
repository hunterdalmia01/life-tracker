"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppContext";
import { api, errorText } from "@/lib/api";
import { fmtNum, prettyDate, weekdayKey } from "@/lib/format";
import type { Analytics, DayPlan, FieldDef, ModuleDef } from "@/lib/types";
import { Bar, DateBar, FieldInput, SaveBar } from "./shared";
import s from "./modules.module.css";

type Data = Record<string, unknown>;

export function ChecklistModule({ mod }: { mod: ModuleDef }) {
  const { config, date, setLeaveGuard } = useApp();
  const period = config.schedule.period;
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [data, setData] = useState<Data>({}); // what's on screen
  const [saved, setSaved] = useState<Data>({}); // what's in the database
  const [stats, setStats] = useState<Analytics | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [loadedDate, setLoadedDate] = useState("");
  const dirty = loadedDate === date && JSON.stringify(data) !== JSON.stringify(saved);
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  const [statsTick, setStatsTick] = useState(0);
  const loadStats = useCallback(() => setStatsTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api<DayPlan>(`/api/v1/plan/${date}`),
      api<{ data: Data }>(`/api/v1/modules/${mod.key}/days/${date}`),
    ])
      .then(([p, d]) => {
        if (!alive) return;
        setPlan(p);
        setLoadedDate(date);
        setData(d.data);
        setSaved(d.data);
        setMessage("");
        setSaveError("");
        setError("");
      })
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, [date, mod.key]);

  useEffect(() => {
    let alive = true;
    api<Analytics>(`/api/v1/analytics/${mod.key}?start=${period.start}&end=${period.end}`)
      .then((a) => alive && setStats(a))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [mod.key, period.start, period.end, statsTick]);

  // One API call, only when you press Save (or Ctrl/Cmd+S).
  const save = useCallback(async () => {
    if (!dirtyRef.current || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const r = await api<{ data: Data }>(`/api/v1/modules/${mod.key}/days/${date}`, { method: "PUT", body: { data } });
      setSaved(r.data);
      setData(r.data);
      setMessage(`Saved ${prettyDate(date)} ✓`);
      loadStats();
    } catch (e) {
      setSaveError(errorText(e));
    } finally {
      setSaving(false);
    }
  }, [data, date, mod.key, loadStats, saving]);

  const discard = () => {
    setData(saved);
    setSaveError("");
  };

  // Local change only; nothing is sent until Save.
  const set = (k: string, v: unknown) => {
    setMessage("");
    setData((cur) => {
      const next = { ...cur };
      if (v === null || v === "" || v === undefined) delete next[k];
      else next[k] = v;
      return next;
    });
  };

  // Warn before leaving this screen, changing day or closing the tab with unsaved changes.
  useEffect(() => {
    setLeaveGuard(() => !dirtyRef.current || window.confirm(`You have unsaved changes for ${prettyDate(date)}. Leave without saving?`));
    return () => setLeaveGuard(null);
  }, [date, setLeaveGuard]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const wd = weekdayKey(date);
  const visible = (f: FieldDef) => {
    if (f.weekdays && !f.weekdays.includes(wd)) return false;
    if (f.only_when_hint && f.hint_ref && !plan?.values[f.hint_ref]) return false;
    return true;
  };
  const target = (f: FieldDef) => (f.target_ref ? Number(plan?.values[f.target_ref] ?? 0) : 0);
  // Text metrics from the schedule that no field uses as a hint are shown as labels for the day.
  const hintRefs = new Set(mod.sections.flatMap((x) => x.fields).map((f) => f.hint_ref).filter(Boolean));
  const dayLabels = config.schedule.metrics
    .filter((m) => m.kind === "text" && !hintRefs.has(m.key) && plan?.values[m.key])
    .map((m) => String(plan?.values[m.key]));
  const goalFields = mod.sections.flatMap((x) => x.fields).filter((f) => f.goal_total && (f.type === "number" || f.type === "money"));

  return (
    <div>
      <header className="pagehead">
        <h1>{mod.title}</h1>
        {mod.description ? <p className="note">{mod.description}</p> : null}
      </header>
      <DateBar />
      <SaveBar dirty={dirty} saving={saving} message={message} error={saveError} onSave={save} onDiscard={discard} />
      <div className="grid2">
        <section className={"card stack " + s.bib} aria-labelledby="day-title">
          <div className="spread">
            <div>
              <h2 id="day-title" className="sectionhead">
                {prettyDate(date)}
                {plan?.in_period ? <span className="note"> · Day {plan.day_index}</span> : null}
              </h2>
              <div className="row">{dayLabels.map((l) => <span key={l} className="chip red">{l}</span>)}</div>
            </div>
          </div>
          {error ? <p className="error" role="alert">{error}</p> : null}

          {mod.sections.map((sec) => {
            const fields = sec.fields.filter(visible);
            if (!fields.length) return null;
            const nums = fields.filter((f) => f.type === "number" || f.type === "money");
            const checks = fields.filter((f) => f.type === "checkbox");
            const others = fields.filter((f) => !nums.includes(f) && !checks.includes(f));
            return (
              <section key={sec.key} className="stack" aria-label={sec.title}>
                <h3 className="sectionhead">{sec.title}</h3>
                {sec.description ? <p className="note">{sec.description}</p> : null}
                {nums.map((f) => {
                  const t = target(f);
                  const val = Number(data[f.key] ?? 0);
                  if (f.target_ref && !t && !val) return null; // nothing planned today
                  const hit = t > 0 && val >= t;
                  return (
                    <div key={f.key} className={s.metric + (hit ? " " + s.hit : "")}>
                      <label htmlFor={`f-${f.key}`}>
                        <b>{f.label}</b>
                        {t ? <small>Target {fmtNum(t, f.unit)}</small> : null}
                      </label>
                      <div className={s.ctl}>
                        <FieldInput id={`f-${f.key}`} f={f} value={data[f.key]} onChange={(v) => set(f.key, v)} />
                        {f.quick_add ? (
                          <button className="btn small" aria-label={`Add ${f.quick_add} ${f.label}`}
                            onClick={() => set(f.key, Math.round((val + (f.quick_add ?? 0)) * 100) / 100)}>
                            +{f.quick_add}
                          </button>
                        ) : null}
                        {t ? (
                          <button className="btn small dark" onClick={() => set(f.key, Math.max(val, t))}>{hit ? "✓" : "Done"}</button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {checks.length ? (
                  <div className={s.checks}>
                    {checks.map((f) => {
                      const hint = f.hint_ref ? plan?.values[f.hint_ref] : null;
                      return (
                        <div key={f.key} className="stack" style={{ gap: 4 }}>
                          <FieldInput f={f} value={data[f.key]} onChange={(v) => set(f.key, v)} />
                          {hint ? <small className="note">{String(hint)}</small> : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {others.map((f) => {
                  const hint = f.hint_ref ? plan?.values[f.hint_ref] : null;
                  return (
                    <label key={f.key} className="label" htmlFor={`f-${f.key}`}>
                      {hint ? <span className={s.hint}>{String(hint)}</span> : null}
                      {f.label}
                      <FieldInput id={`f-${f.key}`} f={f} value={data[f.key]} onChange={(v) => set(f.key, v)} />
                    </label>
                  );
                })}
              </section>
            );
          })}
        </section>

        <section className="card stack" aria-labelledby="totals-title">
          <h2 id="totals-title" className="sectionhead">{period.title}: totals</h2>
          {goalFields.length === 0 ? <p className="note">Add a period goal to a number field in Customize to see progress here.</p> : null}
          {goalFields.map((f) => {
            const done = stats?.totals[f.key] ?? 0;
            const goal = f.goal_total ?? 0;
            return (
              <div key={f.key} className="barrow">
                <div className="spread">
                  <b>{f.label}</b>
                  <span>{fmtNum(done, f.unit)} / {fmtNum(goal, f.unit)}</span>
                </div>
                <Bar pct={goal ? (done / goal) * 100 : 0} />
              </div>
            );
          })}
          {stats ? (
            <div className="stats">
              <div className="stat"><span className="num">{stats.days_logged}</span><small>Days logged</small></div>
              {Object.entries(stats.checked).slice(0, 5).map(([k, n]) => {
                const f = mod.sections.flatMap((x) => x.fields).find((x) => x.key === k);
                return f ? <div key={k} className="stat"><span className="num">{n}</span><small>{f.label}</small></div> : null;
              })}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
