"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppContext";
import { GeneralEditor, GymEditor, MenuEditor, ModulesEditor, OptionsEditor, ScheduleEditor } from "@/components/customize/Editors";
import s from "@/components/customize/customize.module.css";
import type { Mutate } from "@/components/customize/ui";
import { errorText } from "@/lib/api";
import type { AppConfig } from "@/lib/types";

const TABS = [
  ["menu", "Menu"],
  ["modules", "Sections and fields"],
  ["options", "Dropdown lists"],
  ["schedule", "Daily targets"],
  ["gym", "Gym plan"],
  ["general", "General"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Edits the user's config. Saving sends it to the backend, which validates it before storing. */
type Msg = { ok: boolean; text: string } | null;

export default function CustomizePage() {
  const { version, viewing } = useApp();
  // The message lives here so it survives the editor remounting after a save.
  const [msg, setMsg] = useState<Msg>(null);
  // Remount the editor whenever saved settings change, so the draft starts from them.
  return <CustomizeEditor key={`${viewing.id}:${version}`} msg={msg} setMsg={setMsg} />;
}

function CustomizeEditor({ msg, setMsg }: { msg: Msg; setMsg: (m: Msg) => void }) {
  const { config, saveConfig, resetConfig, acting, viewing, setLeaveGuard } = useApp();
  const [draft, setDraft] = useState<AppConfig>(() => structuredClone(config));
  const [tab, setTab] = useState<Tab>("menu");
  const [busy, setBusy] = useState(false);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(config), [draft, config]);

  useEffect(() => {
    setLeaveGuard(() => !dirty || window.confirm("You have unsaved settings. Leave without saving?"));
    return () => setLeaveGuard(null);
  }, [dirty, setLeaveGuard]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const mutate: Mutate = (fn) => {
    setMsg(null);
    setDraft((d) => {
      const c = structuredClone(d);
      fn(c);
      return c;
    });
  };

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await saveConfig(draft);
      setMsg({ ok: true, text: "Saved. The menu and every screen now use these settings." });
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!window.confirm("Reset every setting to the default plan? Your logged data is kept.")) return;
    setBusy(true);
    try {
      await resetConfig();
      setMsg({ ok: true, text: "Settings reset to the default plan." });
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <header className="pagehead">
        <h1>Customize</h1>
        <p className="note">
          {acting ? `You're editing ${viewing.display_name || viewing.email}'s settings. ` : ""}
          Change your menu, sections, fields, dropdowns, daily targets and gym plan. Nothing changes until you save.
        </p>
      </header>

      <div className={s.bar}>
        <div className="row">
          <button className="btn primary" onClick={save} disabled={!dirty || busy}>{busy ? "Saving…" : "Save changes"}</button>
          <button className="btn" onClick={() => { setDraft(structuredClone(config)); setMsg(null); }} disabled={!dirty || busy}>Discard</button>
        </div>
        <button className="btn small" onClick={reset} disabled={busy}>Reset to default plan</button>
        {msg ? <p className={msg.ok ? "okmsg" : "error"} role={msg.ok ? "status" : "alert"} style={{ flexBasis: "100%" }}>{msg.text}</p> : null}
        {dirty && !msg ? <p className="note" style={{ flexBasis: "100%" }}>You have unsaved changes.</p> : null}
      </div>

      <div className={s.tabs} role="tablist" aria-label="Settings">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "menu" ? <MenuEditor draft={draft} mutate={mutate} /> : null}
        {tab === "modules" ? <ModulesEditor draft={draft} mutate={mutate} /> : null}
        {tab === "options" ? <OptionsEditor draft={draft} mutate={mutate} /> : null}
        {tab === "schedule" ? <ScheduleEditor draft={draft} mutate={mutate} /> : null}
        {tab === "gym" ? <GymEditor draft={draft} mutate={mutate} /> : null}
        {tab === "general" ? <GeneralEditor draft={draft} mutate={mutate} /> : null}
      </div>
    </div>
  );
}
