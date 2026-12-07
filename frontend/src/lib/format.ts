import type { Weekday } from "./types";

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const JS_TO_KEY: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Local-date ISO string (never toISOString, which shifts to UTC). */
export function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseIso(s);
  d.setDate(d.getDate() + n);
  return isoLocal(d);
}

export function weekdayKey(s: string): Weekday {
  return JS_TO_KEY[parseIso(s).getDay()];
}

export function prettyDate(s: string): string {
  const d = parseIso(s);
  return `${WEEKDAY_SHORT[d.getDay()]}, ${d.toLocaleString("en-IN", { month: "short" })} ${d.getDate()}`;
}

export function daysBetween(a: string, b: string): string[] {
  const out: string[] = [];
  for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

export function fmtNum(v: number, unit?: string | null): string {
  const n = Math.round(v * 100) / 100;
  if (unit === "₹") return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (unit === "s") {
    const s = Math.round(n);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`;
  }
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 }) + (unit ? ` ${unit}` : "");
}

export function clampDate(d: string, start: string, end: string): string {
  return d < start ? start : d > end ? end : d;
}
