"use client";

import { useEffect, useRef } from "react";
import { useApp } from "@/components/AppContext";
import { addDays, daysBetween, isoLocal, parseIso, WEEKDAY_SHORT } from "@/lib/format";
import type { AppConfig, FieldDef } from "@/lib/types";
import s from "./modules.module.css";

/** Scrollable row of dates across the configured period. */
export function DateBar() {
  const { config, date, setDate } = useApp();
  const { start, end } = config.schedule.period;
  const today = isoLocal(new Date());
  const ref = useRef<HTMLDivElement>(null);
  const days = daysBetween(start, end);

  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    el?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [date]);

  return (
    <div className={s.datebar}>
      <button className="btn icon" aria-label="Previous day" disabled={date <= start} onClick={() => setDate(addDays(date, -1))}>‹</button>
      <div className={s.strip} ref={ref} role="group" aria-label="Choose a day">
        {days.map((d) => {
          const dt = parseIso(d);
          return (
            <button key={d} className={s.day} aria-pressed={d === date} data-today={d === today || undefined} onClick={() => setDate(d)}>
              <span className="num">{dt.getDate()}</span>
              <small>{WEEKDAY_SHORT[dt.getDay()]}</small>
            </button>
          );
        })}
      </div>
      <button className="btn icon" aria-label="Next day" disabled={date >= end} onClick={() => setDate(addDays(date, 1))}>›</button>
      {today >= start && today <= end && date !== today ? (
        <button className="btn small" onClick={() => setDate(today)}>Today</button>
      ) : null}
    </div>
  );
}

export function optionsFor(config: AppConfig, f: FieldDef): { label: string; items: string[] }[] {
  return f.options_ref ? config.options[f.options_ref]?.groups ?? [] : [];
}

/** One input, chosen by the field's type from the config. */
export function FieldInput({
  f,
  value,
  onChange,
  id,
}: {
  f: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  id?: string;
}) {
  const { config } = useApp();
  const v = value ?? "";
  switch (f.type) {
    case "checkbox":
      return (
        <label className="check">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          {f.label}
        </label>
      );
    case "select": {
      const groups = optionsFor(config, f);
      return (
        <select id={id} className="select" value={String(v)} onChange={(e) => onChange(e.target.value || null)} required={f.required}>
          {!f.required || !v ? <option value="">{f.required ? `Choose ${f.label.toLowerCase()}` : "—"}</option> : null}
          {groups.length === 1
            ? groups[0].items.map((o) => <option key={o} value={o}>{o}</option>)
            : groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((o) => <option key={o} value={o}>{o}</option>)}
                </optgroup>
              ))}
        </select>
      );
    }
    case "textarea":
      return (
        <textarea id={id} className="textarea" value={String(v)} maxLength={f.max_length} placeholder={f.placeholder ?? undefined}
          onChange={(e) => onChange(e.target.value)} />
      );
    case "text":
      return (
        <input id={id} className="input" value={String(v)} maxLength={Math.min(f.max_length ?? 300, 300)} placeholder={f.placeholder ?? undefined}
          onChange={(e) => onChange(e.target.value)} />
      );
    default:
      return (
        <input id={id} className="input" type="number" inputMode="decimal" value={v === null ? "" : String(v)}
          min={f.min ?? 0} max={f.max ?? undefined} step={f.step ?? "any"}
          placeholder={f.placeholder ?? f.unit ?? "0"}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
      );
  }
}

/** Sticky bar with Save / Discard. Stays visible below the mobile top bar while scrolling. */
export function SaveBar({
  dirty,
  saving,
  message,
  error,
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  saving: boolean;
  message?: string;
  error?: string;
  onSave: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className={s.savebar} data-dirty={dirty || undefined} role="region" aria-label="Save changes">
      <span className={s.savestate} aria-live="polite">
        {error ? <span className="error">{error}</span> : saving ? "Saving…" : dirty ? "You have unsaved changes" : message || "All changes saved"}
      </span>
      <div className="row">
        <button type="button" className="btn small" onClick={onDiscard} disabled={!dirty || saving}>Discard</button>
        <button type="button" className="btn primary" onClick={onSave} disabled={!dirty || saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

export function Bar({ pct, good }: { pct: number; good?: boolean }) {
  return (
    <div className={"bar" + (good ? " good" : "")} role="img" aria-label={`${Math.round(pct)} percent`}>
      <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}
