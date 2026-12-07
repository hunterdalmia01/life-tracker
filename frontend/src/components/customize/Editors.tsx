"use client";

import { useState } from "react";
import { addDays, daysBetween, isoLocal, prettyDate } from "@/lib/format";
import type { AppConfig, FieldDef, GymExercise, ModuleDef, ModuleType, NavItem, WidgetDef } from "@/lib/types";
import { ICONS, WEEKDAYS } from "@/lib/types";
import s from "./customize.module.css";
import { FIELD_TYPES, move, type Mutate, NumberInput, OrderButtons, slug, WeekdayPicker } from "./ui";

/* ------------------------------------------------------------------ General */
export function GeneralEditor({ draft, mutate }: { draft: AppConfig; mutate: Mutate }) {
  const p = draft.schedule.period;
  return (
    <section className="card stack">
      <h2 className="sectionhead">General</h2>
      <label className="label">App name
        <input className="input" maxLength={80} value={draft.app_title} onChange={(e) => mutate((d) => { d.app_title = e.target.value; })} />
      </label>
      <label className="label">Plan name
        <input className="input" maxLength={80} value={p.title} onChange={(e) => mutate((d) => { d.schedule.period.title = e.target.value; })} />
      </label>
      <div className={s.cols}>
        <label className="label">Start date
          <input className="input" type="date" value={p.start} onChange={(e) => mutate((d) => { d.schedule.period.start = e.target.value; })} />
        </label>
        <label className="label">End date
          <input className="input" type="date" value={p.end} onChange={(e) => mutate((d) => { d.schedule.period.end = e.target.value; })} />
        </label>
      </div>
      <p className="note">The date row, totals and averages all use this period (up to 400 days).</p>
    </section>
  );
}

/* --------------------------------------------------------------------- Menu */
export function MenuEditor({ draft, mutate }: { draft: AppConfig; mutate: Mutate }) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ModuleType>("log");

  function addModule() {
    const label = title.trim();
    if (!label) return;
    mutate((d) => {
      const key = slug(label, [...Object.keys(d.modules), ...d.navigation.map((n) => n.key)]);
      const base: ModuleDef = { key, type, title: label, sections: [], fields: [], goals: [], widgets: [], item_title_field: null, group_by: null };
      if (type === "checklist") {
        base.sections = [{ key: "main", title: label, fields: [{ key: "done", label: "Done", type: "checkbox" }] }];
      } else if (type === "overview") {
        const src = Object.values(d.modules).find((m) => m.type !== "overview");
        base.widgets = src ? [{ type: "stat", label: "Days logged", module: src.key, agg: "days_logged", tone: "neutral" }] : [];
      } else {
        base.fields = [
          { key: "item", label: "Item", type: "text", required: true, max_length: 80 },
          { key: "amount", label: "Amount", type: "number", min: 0 },
        ];
        base.item_title_field = "item";
      }
      d.modules[key] = base;
      const at = d.navigation.findIndex((n) => n.kind !== "module");
      d.navigation.splice(at < 0 ? d.navigation.length : at, 0, { key, label, icon: "star", kind: "module", module: key, enabled: true });
    });
    setTitle("");
  }

  return (
    <section className="card stack">
      <h2 className="sectionhead">Menu</h2>
      <p className="note">Rename, reorder, hide or add menu items. This is what the sidebar and hamburger menu show.</p>
      {draft.navigation.map((n, i) => (
        <div key={n.key} className={s.row}>
          <div className={s.rowhead}>
            <b>{n.label || n.key}</b>
            <OrderButtons label={n.label}
              onUp={() => mutate((d) => move(d.navigation, i, -1))}
              onDown={() => mutate((d) => move(d.navigation, i, 1))}
              onRemove={n.kind === "module" ? () => mutate((d) => { d.navigation.splice(i, 1); }) : undefined} />
          </div>
          <div className={s.cols}>
            <label className="label">Label
              <input className="input" maxLength={80} value={n.label} onChange={(e) => mutate((d) => { d.navigation[i].label = e.target.value; })} />
            </label>
            <label className="label">Icon
              <select className="select" value={n.icon} onChange={(e) => mutate((d) => { d.navigation[i].icon = e.target.value as NavItem["icon"]; })}>
                {ICONS.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
            {n.kind === "module" ? (
              <label className="label">Opens
                <select className="select" value={n.module ?? ""} onChange={(e) => mutate((d) => { d.navigation[i].module = e.target.value; })}>
                  {Object.values(draft.modules).map((m) => <option key={m.key} value={m.key}>{m.title}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {n.kind !== "customize" ? (
            <label className={s.toggle}>
              <input type="checkbox" checked={n.enabled} onChange={(e) => mutate((d) => { d.navigation[i].enabled = e.target.checked; })} /> Show in menu
            </label>
          ) : <p className="note">Customize is always shown so you can come back here.</p>}
        </div>
      ))}
      <div className={s.row}>
        <b>Add a new section</b>
        <div className={s.cols}>
          <label className="label">Name
            <input className="input" maxLength={60} value={title} placeholder="e.g. Water intake" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="label">Kind
            <select className="select" value={type} onChange={(e) => setType(e.target.value as ModuleType)}>
              <option value="log">List of items per day (like Spending)</option>
              <option value="checklist">Daily checklist (like Daily)</option>
              <option value="overview">Dashboard of totals</option>
            </select>
          </label>
        </div>
        <button type="button" className="btn dark" onClick={addModule} disabled={!title.trim()}>Add section</button>
        <p className="note">Then set its fields under Sections and fields.</p>
      </div>
    </section>
  );
}

/* --------------------------------------------------------- Field list editor */
function FieldsEditor({ fields, draft, onChange, allowTargets }: { fields: FieldDef[]; draft: AppConfig; onChange: (fn: (f: FieldDef[]) => void) => void; allowTargets?: boolean }) {
  const optionKeys = Object.keys(draft.options);
  const numberMetrics = draft.schedule.metrics.filter((m) => m.kind === "number");
  const textMetrics = draft.schedule.metrics.filter((m) => m.kind === "text");
  return (
    <div className="stack" style={{ gap: 8 }}>
      {fields.map((f, i) => (
        <div key={f.key} className={s.row} style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
          <div className={s.rowhead}>
            <b>{f.label}</b>
            <OrderButtons label={f.label} onUp={() => onChange((x) => move(x, i, -1))} onDown={() => onChange((x) => move(x, i, 1))}
              onRemove={() => onChange((x) => { x.splice(i, 1); })} />
          </div>
          <div className={s.cols}>
            <label className="label">Label
              <input className="input" maxLength={80} value={f.label} onChange={(e) => onChange((x) => { x[i].label = e.target.value; })} />
            </label>
            <label className="label">Type
              <select className="select" value={f.type} onChange={(e) => onChange((x) => {
                x[i].type = e.target.value as FieldDef["type"];
                if (x[i].type === "select" && !x[i].options_ref) x[i].options_ref = optionKeys[0] ?? null;
              })}>
                {FIELD_TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
              </select>
            </label>
            {f.type === "select" ? (
              <label className="label">Dropdown list
                <select className="select" value={f.options_ref ?? ""} onChange={(e) => onChange((x) => { x[i].options_ref = e.target.value; })}>
                  {optionKeys.map((k) => <option key={k} value={k}>{draft.options[k].label}</option>)}
                </select>
              </label>
            ) : null}
            {f.type === "number" || f.type === "money" ? (
              <>
                <label className="label">Unit
                  <input className="input" maxLength={12} value={f.unit ?? ""} onChange={(e) => onChange((x) => { x[i].unit = e.target.value || null; })} />
                </label>
                <label className="label">Quick-add button
                  <NumberInput value={f.quick_add} onChange={(v) => onChange((x) => { x[i].quick_add = v && v > 0 ? v : null; })} />
                </label>
                <label className="label">Goal for the whole period
                  <NumberInput value={f.goal_total} onChange={(v) => onChange((x) => { x[i].goal_total = v && v > 0 ? v : null; })} />
                </label>
                {allowTargets ? (
                  <label className="label">Daily target from
                    <select className="select" value={f.target_ref ?? ""} onChange={(e) => onChange((x) => { x[i].target_ref = e.target.value || null; })}>
                      <option value="">No daily target</option>
                      {numberMetrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                    </select>
                  </label>
                ) : null}
              </>
            ) : null}
            {f.type === "text" || f.type === "textarea" ? (
              <label className="label">Placeholder
                <input className="input" maxLength={300} value={f.placeholder ?? ""} onChange={(e) => onChange((x) => { x[i].placeholder = e.target.value || null; })} />
              </label>
            ) : null}
            {allowTargets ? (
              <label className="label">Show the day&apos;s note from
                <select className="select" value={f.hint_ref ?? ""} onChange={(e) => onChange((x) => { x[i].hint_ref = e.target.value || null; })}>
                  <option value="">Nothing</option>
                  {textMetrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          <div className="row">
            <label className={s.toggle}><input type="checkbox" checked={!!f.required} onChange={(e) => onChange((x) => { x[i].required = e.target.checked; })} /> Required</label>
            {allowTargets && f.hint_ref ? (
              <label className={s.toggle}><input type="checkbox" checked={!!f.only_when_hint} onChange={(e) => onChange((x) => { x[i].only_when_hint = e.target.checked; })} /> Only on days with a note</label>
            ) : null}
          </div>
          {allowTargets ? <WeekdayPicker value={f.weekdays} onChange={(v) => onChange((x) => { x[i].weekdays = v; })} /> : null}
        </div>
      ))}
      <button type="button" className="btn small" onClick={() => onChange((x) => {
        const all = draft ? Object.values(draft.modules).flatMap((m) => [...m.fields, ...m.sections.flatMap((z) => z.fields)].map((y) => y.key)) : [];
        x.push({ key: slug("New field", [...all, ...x.map((y) => y.key)]), label: "New field", type: "checkbox" });
      })}>+ Add field</button>
    </div>
  );
}

/* --------------------------------------------------- Sections and fields */
export function ModulesEditor({ draft, mutate }: { draft: AppConfig; mutate: Mutate }) {
  const keys = Object.keys(draft.modules);
  const [sel, setSel] = useState(keys[0]);
  const m = draft.modules[sel] ?? draft.modules[keys[0]];
  if (!m) return null;
  const upd = (fn: (m: ModuleDef) => void) => mutate((d) => fn(d.modules[m.key]));
  const used = draft.navigation.some((n) => n.module === m.key) || Object.values(draft.modules).some((x) => x.widgets.some((w) => w.module === m.key));
  const allFields = m.type === "checklist" ? m.sections.flatMap((x) => x.fields) : m.fields;

  return (
    <section className="card stack">
      <h2 className="sectionhead">Sections and fields</h2>
      <label className="label">Section to edit
        <select className="select" value={m.key} onChange={(e) => setSel(e.target.value)}>
          {keys.map((k) => <option key={k} value={k}>{draft.modules[k].title}</option>)}
        </select>
      </label>
      <div className={s.cols}>
        <label className="label">Title
          <input className="input" maxLength={80} value={m.title} onChange={(e) => upd((x) => { x.title = e.target.value; })} />
        </label>
        <label className="label">Description
          <input className="input" maxLength={300} value={m.description ?? ""} onChange={(e) => upd((x) => { x.description = e.target.value || null; })} />
        </label>
      </div>

      {m.type === "checklist" ? (
        <>
          {m.sections.map((sec, si) => (
            <div key={sec.key} className={s.row}>
              <div className={s.rowhead}>
                <input className="input" style={{ maxWidth: 320 }} value={sec.title} maxLength={80} aria-label="Group title"
                  onChange={(e) => upd((x) => { x.sections[si].title = e.target.value; })} />
                <OrderButtons label={sec.title} onUp={() => upd((x) => move(x.sections, si, -1))} onDown={() => upd((x) => move(x.sections, si, 1))}
                  onRemove={() => upd((x) => { x.sections.splice(si, 1); })} />
              </div>
              <FieldsEditor fields={sec.fields} draft={draft} allowTargets onChange={(fn) => upd((x) => fn(x.sections[si].fields))} />
            </div>
          ))}
          <button type="button" className="btn small" onClick={() => upd((x) => {
            x.sections.push({ key: slug("group", x.sections.map((z) => z.key)), title: "New group", fields: [] });
          })}>+ Add group</button>
        </>
      ) : null}

      {m.type === "log" || m.type === "workout" ? (
        <>
          <FieldsEditor fields={m.fields} draft={draft} onChange={(fn) => upd((x) => fn(x.fields))} />
          <div className={s.cols}>
            <label className="label">Item title
              <select className="select" value={m.item_title_field ?? ""} onChange={(e) => upd((x) => { x.item_title_field = e.target.value || null; })}>
                <option value="">First field</option>
                {m.fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </label>
            <label className="label">Group items by
              <select className="select" value={m.group_by ?? ""} onChange={(e) => upd((x) => { x.group_by = e.target.value || null; })}>
                <option value="">No grouping</option>
                {m.fields.filter((f) => f.type === "select").map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </label>
          </div>
          <h3 className="sectionhead" style={{ fontSize: 16 }}>Goals</h3>
          {m.goals.map((g, gi) => (
            <div key={g.key} className={s.row}>
              <div className={s.rowhead}>
                <b>{g.label}</b>
                <button type="button" className="btn small icon" aria-label={`Remove ${g.label}`} onClick={() => upd((x) => { x.goals.splice(gi, 1); })}>×</button>
              </div>
              <div className={s.cols}>
                <label className="label">Label<input className="input" maxLength={80} value={g.label} onChange={(e) => upd((x) => { x.goals[gi].label = e.target.value; })} /></label>
                <label className="label">Field
                  <select className="select" value={g.field} onChange={(e) => upd((x) => { x.goals[gi].field = e.target.value; })}>
                    {m.fields.filter((f) => f.type === "number" || f.type === "money").map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                  </select>
                </label>
                <label className="label">Value<NumberInput value={g.value} onChange={(v) => upd((x) => { x.goals[gi].value = v; })} /></label>
                <label className="label">Per
                  <select className="select" value={g.period} onChange={(e) => upd((x) => { x.goals[gi].period = e.target.value as "day" | "range"; })}>
                    <option value="day">Day</option><option value="range">Whole period</option>
                  </select>
                </label>
                <label className="label">Aim
                  <select className="select" value={g.direction} onChange={(e) => upd((x) => { x.goals[gi].direction = e.target.value as "at_most" | "at_least"; })}>
                    <option value="at_most">Stay under</option><option value="at_least">Reach at least</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
          {m.fields.some((f) => f.type === "number" || f.type === "money") ? (
            <button type="button" className="btn small" onClick={() => upd((x) => {
              const f = x.fields.find((y) => y.type === "number" || y.type === "money")!;
              x.goals.push({ key: slug("goal", x.goals.map((z) => z.key)), label: `${f.label} goal`, field: f.key, period: "day", value: null, direction: "at_most" });
            })}>+ Add goal</button>
          ) : null}
        </>
      ) : null}

      {m.type === "overview" ? <WidgetsEditor m={m} draft={draft} upd={upd} /> : null}

      <div className="row" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
        <button type="button" className="btn small" disabled={used}
          onClick={() => {
            if (!window.confirm(`Delete "${m.title}"? Its logged data stays in the database but won't be shown.`)) return;
            mutate((d) => { delete d.modules[m.key]; });
            setSel(keys.find((k) => k !== m.key) ?? "");
          }}>
          Delete this section
        </button>
        {used ? <span className="note">Remove it from the menu and from dashboards first.</span> : null}
        <span className="note">{allFields.length} field{allFields.length === 1 ? "" : "s"}</span>
      </div>
    </section>
  );
}

function WidgetsEditor({ m, draft, upd }: { m: ModuleDef; draft: AppConfig; upd: (fn: (m: ModuleDef) => void) => void }) {
  const sources = Object.values(draft.modules).filter((x) => x.type !== "overview");
  const fieldsOf = (k: string) => {
    const src = draft.modules[k];
    return src ? (src.type === "checklist" ? src.sections.flatMap((x) => x.fields) : src.fields) : [];
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <h3 className="sectionhead" style={{ fontSize: 16 }}>Dashboard widgets</h3>
      {m.widgets.map((w, i) => {
        const fs = fieldsOf(w.module);
        return (
          <div key={i} className={s.row}>
            <div className={s.rowhead}>
              <b>{w.label}</b>
              <OrderButtons label={w.label} onUp={() => upd((x) => move(x.widgets, i, -1))} onDown={() => upd((x) => move(x.widgets, i, 1))}
                onRemove={() => upd((x) => { x.widgets.splice(i, 1); })} />
            </div>
            <div className={s.cols}>
              <label className="label">Label<input className="input" maxLength={80} value={w.label} onChange={(e) => upd((x) => { x.widgets[i].label = e.target.value; })} /></label>
              <label className="label">Kind
                <select className="select" value={w.type} onChange={(e) => upd((x) => { x.widgets[i].type = e.target.value as WidgetDef["type"]; })}>
                  <option value="stat">Number</option><option value="group_bars">Bars by category</option>
                  <option value="top_items">Top 5 items</option><option value="day_table">Table by day</option>
                </select>
              </label>
              <label className="label">Data from
                <select className="select" value={w.module} onChange={(e) => upd((x) => { x.widgets[i].module = e.target.value; x.widgets[i].field = null; x.widgets[i].by = null; })}>
                  {sources.map((x) => <option key={x.key} value={x.key}>{x.title}</option>)}
                </select>
              </label>
              <label className="label">Field
                <select className="select" value={w.field ?? ""} onChange={(e) => upd((x) => { x.widgets[i].field = e.target.value || null; })}>
                  <option value="">—</option>
                  {fs.filter((f) => f.type === "number" || f.type === "money").map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                </select>
              </label>
              {w.type === "group_bars" ? (
                <label className="label">Group by
                  <select className="select" value={w.by ?? ""} onChange={(e) => upd((x) => { x.widgets[i].by = e.target.value || null; })}>
                    <option value="">—</option>
                    {fs.filter((f) => f.type === "select").map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                  </select>
                </label>
              ) : null}
              {w.type === "stat" ? (
                <label className="label">Show
                  <select className="select" value={w.agg} onChange={(e) => upd((x) => { x.widgets[i].agg = e.target.value as WidgetDef["agg"]; })}>
                    <option value="sum">Total</option><option value="avg_per_day">Average per day</option>
                    <option value="count">Number of items</option><option value="days_logged">Days logged</option>
                  </select>
                </label>
              ) : null}
              <label className="label">Colour
                <select className="select" value={w.tone} onChange={(e) => upd((x) => { x.widgets[i].tone = e.target.value as WidgetDef["tone"]; })}>
                  <option value="neutral">Neutral</option><option value="good">Green</option><option value="bad">Red</option>
                </select>
              </label>
            </div>
          </div>
        );
      })}
      {sources.length ? (
        <button type="button" className="btn small" onClick={() => upd((x) => {
          x.widgets.push({ type: "stat", label: "New number", module: sources[0].key, agg: "days_logged", tone: "neutral" });
        })}>+ Add widget</button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ Dropdown lists */
export function OptionsEditor({ draft, mutate }: { draft: AppConfig; mutate: Mutate }) {
  const [name, setName] = useState("");
  return (
    <section className="card stack">
      <h2 className="sectionhead">Dropdown lists</h2>
      <p className="note">One option per line. Categories, units, meals, sets and the exercise library are all edited here.</p>
      {Object.entries(draft.options).map(([key, list]) => (
        <details key={key} className={s.row}>
          <summary style={{ cursor: "pointer", fontWeight: 700, minHeight: 32 }}>{list.label} · {list.groups.reduce((t, g) => t + g.items.length, 0)} options</summary>
          <label className="label">List name
            <input className="input" maxLength={80} value={list.label} onChange={(e) => mutate((d) => { d.options[key].label = e.target.value; })} />
          </label>
          {list.groups.map((g, gi) => (
            <div key={gi} className="stack" style={{ gap: 6 }}>
              <div className={s.rowhead}>
                <input className="input" style={{ maxWidth: 320 }} maxLength={80} value={g.label} aria-label="Group name"
                  onChange={(e) => mutate((d) => { d.options[key].groups[gi].label = e.target.value; })} />
                {list.groups.length > 1 ? (
                  <OrderButtons label={g.label} onUp={() => mutate((d) => move(d.options[key].groups, gi, -1))} onDown={() => mutate((d) => move(d.options[key].groups, gi, 1))}
                    onRemove={() => mutate((d) => { d.options[key].groups.splice(gi, 1); })} />
                ) : null}
              </div>
              <textarea className="textarea" rows={Math.min(12, Math.max(3, g.items.length))} aria-label={`${g.label} options`}
                value={g.items.join("\n")}
                onChange={(e) => mutate((d) => {
                  d.options[key].groups[gi].items = [...new Set(e.target.value.split("\n").map((x) => x.slice(0, 60)))].filter((x, idx, arr) => x.trim() || idx === arr.length - 1);
                })}
                onBlur={() => mutate((d) => { d.options[key].groups[gi].items = d.options[key].groups[gi].items.map((x) => x.trim()).filter(Boolean); })} />
            </div>
          ))}
          <button type="button" className="btn small" onClick={() => mutate((d) => { d.options[key].groups.push({ label: "New group", items: ["New option"] }); })}>+ Add group</button>
        </details>
      ))}
      <div className={s.row}>
        <b>New dropdown list</b>
        <div className="row">
          <input className="input" style={{ maxWidth: 320 }} maxLength={60} placeholder="e.g. Water units" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn dark" disabled={!name.trim()} onClick={() => {
            mutate((d) => { d.options[slug(name, Object.keys(d.options))] = { label: name.trim(), editable: true, groups: [{ label: "Options", items: ["Option 1"] }] }; });
            setName("");
          }}>Add list</button>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- Schedule */
export function ScheduleEditor({ draft, mutate }: { draft: AppConfig; mutate: Mutate }) {
  const { start, end } = draft.schedule.period;
  const days = daysBetween(start, end);
  const metrics = draft.schedule.metrics;
  const [newMetric, setNewMetric] = useState("");
  const [kind, setKind] = useState<"number" | "text">("number");

  return (
    <section className="card stack">
      <h2 className="sectionhead">Daily targets and notes</h2>
      <p className="note">Each column is a value the app can show for a day: a target (e.g. push-ups) or a note (e.g. what to read). Link them to fields under Sections and fields.</p>
      <div className="tablewrap" style={{ maxHeight: "60vh" }}>
        <table className={s.grid}>
          <thead>
            <tr><th>Date</th>{metrics.map((m) => <th key={m.key}>{m.label}{m.unit ? ` (${m.unit})` : ""}</th>)}</tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d}>
                <td>{prettyDate(d)}</td>
                {metrics.map((m) => {
                  const v = draft.schedule.days[d]?.[m.key];
                  return (
                    <td key={m.key}>
                      <input className={m.kind === "text" ? s.wide : ""} aria-label={`${m.label} on ${d}`} type={m.kind === "number" ? "number" : "text"}
                        value={v ?? ""} maxLength={300}
                        onChange={(e) => mutate((c) => {
                          const raw = e.target.value;
                          const day = (c.schedule.days[d] ??= {});
                          if (raw === "") delete day[m.key];
                          else day[m.key] = m.kind === "number" ? Number(raw) : raw;
                          if (!Object.keys(day).length) delete c.schedule.days[d];
                        })} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.row}>
        <b>Columns</b>
        {metrics.map((m, i) => (
          <div key={m.key} className={s.rowhead}>
            <input className="input" style={{ maxWidth: 260 }} value={m.label} maxLength={80} aria-label="Column name"
              onChange={(e) => mutate((c) => { c.schedule.metrics[i].label = e.target.value; })} />
            <span className="note">{m.kind === "number" ? "Number" : "Note"}</span>
            <OrderButtons label={m.label} onUp={() => mutate((c) => move(c.schedule.metrics, i, -1))} onDown={() => mutate((c) => move(c.schedule.metrics, i, 1))}
              onRemove={() => mutate((c) => {
                c.schedule.metrics.splice(i, 1);
                for (const day of Object.values(c.schedule.days)) delete day[m.key];
                for (const mod of Object.values(c.modules))
                  for (const f of [...mod.fields, ...mod.sections.flatMap((x) => x.fields)]) {
                    if (f.target_ref === m.key) f.target_ref = null;
                    if (f.hint_ref === m.key) { f.hint_ref = null; f.only_when_hint = false; }
                  }
              })} />
          </div>
        ))}
        <div className="row">
          <input className="input" style={{ maxWidth: 260 }} maxLength={60} placeholder="New column, e.g. Water (L)" value={newMetric} onChange={(e) => setNewMetric(e.target.value)} />
          <select className="select" style={{ maxWidth: 160 }} value={kind} onChange={(e) => setKind(e.target.value as "number" | "text")}>
            <option value="number">Number</option><option value="text">Note</option>
          </select>
          <button type="button" className="btn dark" disabled={!newMetric.trim()} onClick={() => {
            mutate((c) => { c.schedule.metrics.push({ key: slug(newMetric, c.schedule.metrics.map((x) => x.key)), label: newMetric.trim(), kind }); });
            setNewMetric("");
          }}>Add column</button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- Gym */
export function GymEditor({ draft, mutate }: { draft: AppConfig; mutate: Mutate }) {
  const gym = draft.schedule.gym;
  const sessionKeys = gym ? Object.keys(gym.sessions) : [];
  const [sel, setSel] = useState(sessionKeys[0] ?? "");
  // Exercise names come from the dropdown list used by the workout section's main field.
  const wm = Object.values(draft.modules).find((m) => m.type === "workout");
  const wf = wm?.fields.find((f) => f.key === wm.item_title_field) ?? wm?.fields.find((f) => f.type === "select");
  const library = wf?.options_ref ? draft.options[wf.options_ref] : undefined;
  const libItems = library ? library.groups.flatMap((g) => g.items) : [];

  if (!gym) {
    return (
      <section className="card stack">
        <h2 className="sectionhead">Gym plan</h2>
        <button type="button" className="btn dark" onClick={() => mutate((d) => {
          d.schedule.gym = { weekly: { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null }, sessions: { day_a: { title: "Day A", exercises: [], core: [], cardio_min: 0 } }, phases: [] };
        })}>Create a gym plan</button>
      </section>
    );
  }
  const ses = gym.sessions[sel] ?? gym.sessions[sessionKeys[0]];
  const sesKey = gym.sessions[sel] ? sel : sessionKeys[0];

  const exRows = (list: "exercises" | "core") => (
    <div className="tablewrap">
      <table className={s.grid}>
        <thead><tr><th>Exercise</th><th>Sets (light weeks)</th><th>Sets (full weeks)</th><th>Reps</th><th></th></tr></thead>
        <tbody>
          {ses[list].map((e: GymExercise, i: number) => (
            <tr key={i}>
              <td><input className={s.wide} list="exercise-library" value={e.name} maxLength={60} aria-label="Exercise"
                onChange={(ev) => mutate((d) => { d.schedule.gym!.sessions[sesKey][list][i].name = ev.target.value; })} /></td>
              <td><input type="number" min={0} max={12} value={e.sets_light} aria-label="Sets in light weeks"
                onChange={(ev) => mutate((d) => { d.schedule.gym!.sessions[sesKey][list][i].sets_light = Number(ev.target.value) || 0; })} /></td>
              <td><input type="number" min={0} max={12} value={e.sets_full} aria-label="Sets in full weeks"
                onChange={(ev) => mutate((d) => { d.schedule.gym!.sessions[sesKey][list][i].sets_full = Number(ev.target.value) || 0; })} /></td>
              <td><input value={e.reps} maxLength={24} aria-label="Reps"
                onChange={(ev) => mutate((d) => { d.schedule.gym!.sessions[sesKey][list][i].reps = ev.target.value; })} /></td>
              <td><OrderButtons label={e.name} onUp={() => mutate((d) => move(d.schedule.gym!.sessions[sesKey][list], i, -1))}
                onDown={() => mutate((d) => move(d.schedule.gym!.sessions[sesKey][list], i, 1))}
                onRemove={() => mutate((d) => { d.schedule.gym!.sessions[sesKey][list].splice(i, 1); })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn small" style={{ marginTop: 6 }} onClick={() => mutate((d) => {
        d.schedule.gym!.sessions[sesKey][list].push({ name: libItems[0] ?? "Exercise", sets_light: 2, sets_full: 3, reps: "8-12" });
      })}>+ Add exercise</button>
    </div>
  );

  return (
    <section className="card stack">
      <h2 className="sectionhead">Gym plan</h2>
      <datalist id="exercise-library">{libItems.map((x) => <option key={x} value={x} />)}</datalist>

      <h3 className="sectionhead" style={{ fontSize: 16 }}>Weekly schedule</h3>
      <div className={s.cols}>
        {WEEKDAYS.map((w) => (
          <label key={w} className="label" style={{ textTransform: "capitalize" }}>{w}
            <select className="select" value={gym.weekly[w] ?? ""} onChange={(e) => mutate((d) => { d.schedule.gym!.weekly[w] = e.target.value || null; })}>
              <option value="">Rest</option>
              {sessionKeys.map((k) => <option key={k} value={k}>{gym.sessions[k].title}</option>)}
            </select>
          </label>
        ))}
      </div>

      <h3 className="sectionhead" style={{ fontSize: 16 }}>Sessions</h3>
      <div className="row">
        <select className="select" style={{ maxWidth: 280 }} value={sesKey} onChange={(e) => setSel(e.target.value)} aria-label="Session to edit">
          {sessionKeys.map((k) => <option key={k} value={k}>{gym.sessions[k].title}</option>)}
        </select>
        <button type="button" className="btn small" onClick={() => {
          const k = slug("session", sessionKeys);
          mutate((d) => { d.schedule.gym!.sessions[k] = { title: "New session", exercises: [], core: [], cardio_min: 0 }; });
          setSel(k);
        }}>+ New session</button>
        <button type="button" className="btn small" disabled={Object.values(gym.weekly).includes(sesKey) || sessionKeys.length < 2}
          onClick={() => { mutate((d) => { delete d.schedule.gym!.sessions[sesKey]; }); setSel(""); }}>Delete session</button>
      </div>
      {ses ? (
        <div className={s.row}>
          <div className={s.cols}>
            <label className="label">Name<input className="input" maxLength={80} value={ses.title} onChange={(e) => mutate((d) => { d.schedule.gym!.sessions[sesKey].title = e.target.value; })} /></label>
            <label className="label">Focus<input className="input" maxLength={300} value={ses.focus ?? ""} onChange={(e) => mutate((d) => { d.schedule.gym!.sessions[sesKey].focus = e.target.value || null; })} /></label>
            <label className="label">Cardio after (min)<NumberInput value={ses.cardio_min} onChange={(v) => mutate((d) => { d.schedule.gym!.sessions[sesKey].cardio_min = Math.max(0, Math.min(240, v ?? 0)); })} /></label>
            <label className="label">Note<input className="input" maxLength={300} value={ses.note ?? ""} onChange={(e) => mutate((d) => { d.schedule.gym!.sessions[sesKey].note = e.target.value || null; })} /></label>
          </div>
          <b>Exercises</b>
          {exRows("exercises")}
          <b>Core</b>
          {exRows("core")}
        </div>
      ) : null}

      <h3 className="sectionhead" style={{ fontSize: 16 }}>Weeks (light or full volume)</h3>
      <div className="tablewrap">
        <table className={s.grid}>
          <thead><tr><th>Name</th><th>Start</th><th>End</th><th>Reps in reserve</th><th>Volume</th><th></th></tr></thead>
          <tbody>
            {gym.phases.map((p, i) => (
              <tr key={i}>
                <td><input className={s.wide} maxLength={80} value={p.label} aria-label="Week name" onChange={(e) => mutate((d) => { d.schedule.gym!.phases[i].label = e.target.value; })} /></td>
                <td><input style={{ width: 150 }} type="date" value={p.start} aria-label="Start" onChange={(e) => mutate((d) => { d.schedule.gym!.phases[i].start = e.target.value; })} /></td>
                <td><input style={{ width: 150 }} type="date" value={p.end} aria-label="End" onChange={(e) => mutate((d) => { d.schedule.gym!.phases[i].end = e.target.value; })} /></td>
                <td><input value={p.rir} maxLength={10} aria-label="Reps in reserve" onChange={(e) => mutate((d) => { d.schedule.gym!.phases[i].rir = e.target.value; })} /></td>
                <td>
                  <select className="select" style={{ minHeight: 36 }} value={p.volume} aria-label="Volume" onChange={(e) => mutate((d) => { d.schedule.gym!.phases[i].volume = e.target.value as "light" | "full"; })}>
                    <option value="light">Light</option><option value="full">Full</option>
                  </select>
                </td>
                <td><button type="button" className="btn small icon" aria-label="Remove week" onClick={() => mutate((d) => { d.schedule.gym!.phases.splice(i, 1); })}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn small" onClick={() => mutate((d) => {
        const last = d.schedule.gym!.phases.at(-1);
        const start = last ? addDays(last.end, 1) : isoLocal(new Date());
        d.schedule.gym!.phases.push({ label: `Week ${d.schedule.gym!.phases.length + 1}`, start, end: addDays(start, 6), rir: "2", volume: "full" });
      })}>+ Add week</button>
    </section>
  );
}
