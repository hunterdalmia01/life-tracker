"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, errorText, getActAs, setActAs as storeActAs } from "@/lib/api";
import { clampDate, isoLocal } from "@/lib/format";
import type { AppConfig, Profile } from "@/lib/types";

interface Ctx {
  me: Profile;
  viewing: Profile;
  acting: boolean;
  config: AppConfig;
  version: number;
  date: string;
  setDate: (d: string) => void;
  saveConfig: (c: AppConfig) => Promise<void>;
  resetConfig: () => Promise<void>;
  reload: () => Promise<void>;
  openAccount: (userId: string | null) => Promise<void>;
  /** A screen with unsaved changes registers a check here; navigation asks it first. */
  setLeaveGuard: (fn: (() => boolean) | null) => void;
  /** True if it's OK to leave the current screen (no unsaved changes, or the user agreed). */
  confirmLeave: () => boolean;
}

const AppCtx = createContext<Ctx | null>(null);

// The current screen's "unsaved changes?" check. One app shell per page, so module scope is enough.
let leaveGuard: (() => boolean) | null = null;
const confirmLeave = () => (leaveGuard ? leaveGuard() : true);
const setLeaveGuard = (fn: (() => boolean) | null) => {
  leaveGuard = fn;
};

type Loaded = { me: Profile; viewing: Profile; acting: boolean; config: AppConfig; version: number };

async function fetchAll(): Promise<Loaded> {
  const [who, cfg] = await Promise.all([
    api<{ me: Profile; viewing: Profile; acting: boolean }>("/api/v1/me"),
    api<{ version: number; config: AppConfig }>("/api/v1/config"),
  ]);
  return { ...who, config: cfg.config, version: cfg.version };
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [date, setDateRaw] = useState(() => isoLocal(new Date()));

  const load = useCallback(async () => {
    let loaded: Loaded;
    try {
      loaded = await fetchAll();
    } catch (e) {
      // A stale act-as (user removed, or role revoked) falls back to your own account.
      if (!getActAs()) return setError(errorText(e));
      storeActAs(null);
      try {
        loaded = await fetchAll();
      } catch (e2) {
        return setError(errorText(e2));
      }
    }
    setState(loaded);
    const p = loaded.config.schedule.period;
    setDateRaw((d) => clampDate(d, p.start, p.end));
    setError("");
  }, []);

  useEffect(() => {
    // Initial load; state is set after the requests resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const value = useMemo<Ctx | null>(() => {
    if (!state) return null;
    return {
      ...state,
      date,
      setLeaveGuard,
      confirmLeave,
      setDate: (d: string) => {
        if (d === date || !confirmLeave()) return;
        const p = state.config.schedule.period;
        setDateRaw(clampDate(d, p.start, p.end));
      },
      saveConfig: async (c: AppConfig) => {
        const r = await api<{ version: number; config: AppConfig }>("/api/v1/config", {
          method: "PUT",
          body: { version: state.version, config: c },
        });
        setState((s) => (s ? { ...s, config: r.config, version: r.version } : s));
      },
      resetConfig: async () => {
        const r = await api<{ version: number; config: AppConfig }>("/api/v1/config/reset", { method: "POST" });
        setState((s) => (s ? { ...s, config: r.config, version: r.version } : s));
      },
      reload: load,
      openAccount: async (userId: string | null) => {
        if (!confirmLeave()) return;
        storeActAs(userId && userId !== state.me.id ? userId : null);
        setState(null);
        await load();
      },
    };
  }, [state, date, load]);

  if (error) {
    return (
      <main style={{ padding: 24, maxWidth: 560, margin: "10vh auto" }} className="stack">
        <h1>Couldn&apos;t load your tracker</h1>
        <p className="error" role="alert">{error}</p>
        <button className="btn primary" onClick={() => load()}>Try again</button>
      </main>
    );
  }
  if (!value) {
    return (
      <main style={{ padding: 24 }} className="stack" aria-busy="true">
        <div className="skeleton" />
        <div className="skeleton" />
      </main>
    );
  }
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
