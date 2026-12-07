// Mirrors backend/app/services/config/schemas.py

export type FieldType = "number" | "money" | "text" | "textarea" | "select" | "checkbox";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  unit?: string | null;
  min?: number | null;
  max?: number | null;
  step?: number | null;
  quick_add?: number | null;
  required?: boolean;
  max_length?: number;
  placeholder?: string | null;
  options_ref?: string | null;
  default?: string | number | boolean | null;
  target_ref?: string | null;
  hint_ref?: string | null;
  goal_total?: number | null;
  weekdays?: Weekday[] | null;
  only_when_hint?: boolean;
  in_summary?: boolean;
}

export interface SectionDef {
  key: string;
  title: string;
  description?: string | null;
  fields: FieldDef[];
}

export interface GoalDef {
  key: string;
  label: string;
  field: string;
  period: "day" | "range";
  value?: number | null;
  direction: "at_most" | "at_least";
}

export interface WidgetDef {
  type: "stat" | "group_bars" | "day_table" | "top_items";
  label: string;
  module: string;
  field?: string | null;
  by?: string | null;
  agg: "sum" | "avg_per_day" | "count" | "days_logged";
  tone: "good" | "bad" | "neutral";
}

export type ModuleType = "checklist" | "log" | "overview" | "workout";

export interface ModuleDef {
  key: string;
  type: ModuleType;
  title: string;
  description?: string | null;
  sections: SectionDef[];
  fields: FieldDef[];
  item_title_field?: string | null;
  group_by?: string | null;
  goals: GoalDef[];
  widgets: WidgetDef[];
}

export type Icon =
  | "calendar" | "wallet" | "piggy" | "chart" | "food" | "dumbbell" | "book" | "settings" | "shield" | "check" | "heart" | "star";
export const ICONS: Icon[] = ["calendar", "wallet", "piggy", "chart", "food", "dumbbell", "book", "settings", "shield", "check", "heart", "star"];

export interface NavItem {
  key: string;
  label: string;
  icon: Icon;
  kind: "module" | "customize" | "admin";
  module?: string | null;
  enabled: boolean;
}

export interface OptionList {
  label: string;
  editable: boolean;
  groups: { label: string; items: string[] }[];
}

export interface MetricDef {
  key: string;
  label: string;
  kind: "number" | "text";
  unit?: string | null;
}

export interface GymExercise {
  name: string;
  sets_light: number;
  sets_full: number;
  reps: string;
}

export interface GymSession {
  title: string;
  focus?: string | null;
  exercises: GymExercise[];
  core: GymExercise[];
  cardio_min: number;
  note?: string | null;
}

export interface GymPhase {
  start: string;
  end: string;
  label: string;
  rir: string;
  volume: "light" | "full";
}

export interface AppConfig {
  schema_version: 1;
  app_title: string;
  navigation: NavItem[];
  modules: Record<string, ModuleDef>;
  options: Record<string, OptionList>;
  schedule: {
    period: { start: string; end: string; title: string };
    metrics: MetricDef[];
    days: Record<string, Record<string, number | string>>;
    gym?: {
      weekly: Record<Weekday, string | null>;
      sessions: Record<string, GymSession>;
      phases: GymPhase[];
    } | null;
  };
}

export interface Profile {
  id: string;
  email: string | null;
  display_name: string;
  role: "user" | "super_admin";
}

export interface DayPlan {
  date: string;
  weekday: Weekday;
  in_period: boolean;
  day_index: number;
  values: Record<string, number | string>;
  gym: null | {
    session_key: string;
    title: string;
    focus?: string | null;
    note?: string | null;
    cardio_min: number;
    phase: GymPhase | null;
    exercises: { name: string; sets: number; reps: string }[];
    core: { name: string; sets: number; reps: string }[];
  };
}

export interface LogItem {
  id: string;
  date: string;
  data: Record<string, unknown>;
}

export interface Analytics {
  count: number;
  days_logged: number;
  totals: Record<string, number>;
  checked: Record<string, number>;
  days: { date: string; count: number; sums: Record<string, number>; checked: Record<string, number> }[];
  groups: Record<string, Record<string, Record<string, number>>>;
  top: Record<string, LogItem[]>;
}
