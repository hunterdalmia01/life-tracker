"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppContext";
import { api, errorText } from "@/lib/api";
import { fmtNum, prettyDate, weekdayKey } from "@/lib/format";
import type { Analytics, DayPlan, FieldDef, ModuleDef } from "@/lib/types";
import { Bar, DateBar, FieldInput } from "./shared";
import s from "./modules.module.css";

type Data = Record<string, unknown>;

export function ChecklistModule({ mod }: { mod: ModuleDef }) {
  const { config, date } = useApp();
  const period = config.schedule.period;
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [data, setData] = useState<Data>({});
  const [stats, setStats] = useState<Analytics | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Data>({});
  const loadedFor = useRef<string>("");

  const [statsTick, setStatsTick] = useState(0);
  const loadStats = useCallback(() => setStatsTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    loadedFor.current = "";
    Promise.all([
      api<DayPlan>(`/api/v1/plan/${date}`),
      api<{ data: Data }>(`/api/v1/modules/${mod.key}/days/${date}`),
    ])
      .then(([p, d]) => {
        if (!alive) return;
        setPlan(p);
        setData(d.data);
        latest.current = d.data;
        loadedFor.current = date;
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

  const save = useCallback(
    (next: Data) => {
      latest.current = next;
      setData(next);
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      const forDate = date;
      timer.current = setTimeout(async () => {
        if (loadedFor.current !== forDate) return;
        try {
          await api(`/api/v1/modules/${mod.key}/days/${forDate}`, { method: "PUT", body: { data: latest.current } });
          setStatus("saved");
          loadStats();
        } catch (e) {
          setStatus("error");
          setError(errorText(e));
        }
      }, 600);
    },
    [date, mod.key, loadStats],
  );

  const set = (k: string, v: unknown) => {
    const next = { ...latest.current };
    if (v === null || v === "" || v === undefined) delete next[k];
    else next[k] = v;
    save(next);
  };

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
            <span className="note" aria-live="polite">
              {status === "saving" ? "Saving…" : status === "saved" ? "Saved ✓" : status === "error" ? "Not saved" : ""}
            </span>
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
