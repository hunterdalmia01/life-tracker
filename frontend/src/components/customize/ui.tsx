"use client";

import type { AppConfig, FieldType, Weekday } from "@/lib/types";
import { WEEKDAYS } from "@/lib/types";
import s from "./customize.module.css";

export type Mutate = (fn: (d: AppConfig) => void) => void;

export const FIELD_TYPES: { v: FieldType; l: string }[] = [
  { v: "number", l: "Number" },
  { v: "money", l: "Money (₹)" },
  { v: "text", l: "Short text" },
  { v: "textarea", l: "Long text" },
  { v: "select", l: "Dropdown" },
  { v: "checkbox", l: "Tick box" },
];

/** Turns a label into a config key: lower-case letters, digits and underscores. */
export function slug(label: string, taken: string[]): string {
  let base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
  if (!/^[a-z]/.test(base)) base = "f_" + base;
  base = base || "field";
  let k = base;
  for (let i = 2; taken.includes(k); i++) k = `${base}_${i}`;
  return k;
}

export function move<T>(arr: T[], i: number, dir: -1 | 1) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}

export function OrderButtons({ onUp, onDown, onRemove, label }: { onUp: () => void; onDown: () => void; onRemove?: () => void; label: string }) {
  return (
    <div className={s.order}>
      <button type="button" className="btn small icon" onClick={onUp} aria-label={`Move ${label} up`}>↑</button>
      <button type="button" className="btn small icon" onClick={onDown} aria-label={`Move ${label} down`}>↓</button>
      {onRemove ? <button type="button" className="btn small icon" onClick={onRemove} aria-label={`Remove ${label}`}>×</button> : null}
    </div>
  );
}

export function WeekdayPicker({ value, onChange }: { value: Weekday[] | null | undefined; onChange: (v: Weekday[] | null) => void }) {
  const set = new Set(value ?? WEEKDAYS);
  return (
    <div className={s.days} role="group" aria-label="Show on these days">
      {WEEKDAYS.map((d) => (
        <button key={d} type="button" aria-pressed={set.has(d)} className={s.dayBtn}
          onClick={() => {
            const next = new Set(set);
            if (next.has(d)) next.delete(d);
            else next.add(d);
            onChange(next.size === 7 ? null : WEEKDAYS.filter((x) => next.has(x)));
          }}>
          {d.slice(0, 2)}
        </button>
      ))}
    </div>
  );
}

export function NumberInput({ value, onChange, placeholder, step }: { value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; step?: number }) {
  return (
    <input className="input" type="number" inputMode="decimal" step={step ?? "any"} value={value ?? ""} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
  );
}
