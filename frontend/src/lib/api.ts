"use client";

import { supabaseBrowser } from "@/lib/supabase/client";

const API = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const ACT_AS_KEY = "lt.actAs";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function getActAs(): string | null {
  try {
    return sessionStorage.getItem(ACT_AS_KEY);
  } catch {
    return null;
  }
}

export function setActAs(id: string | null) {
  try {
    if (id) sessionStorage.setItem(ACT_AS_KEY, id);
    else sessionStorage.removeItem(ACT_AS_KEY);
  } catch {
    /* storage unavailable: act-as lasts until reload */
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await supabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    // Outside React's render tree, so a hard navigation is the reliable option here.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
    throw new ApiError(401, "unauthorized", "Please sign in.");
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  const actAs = getActAs();
  if (actAs) headers["X-Act-As"] = actAs;

  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    throw new ApiError(0, "network", "Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body?.error ?? {};
    if (res.status === 401) {
      await supabaseBrowser().auth.signOut();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
    throw new ApiError(res.status, err.code ?? "error", err.message ?? "Something went wrong.", err.details);
  }
  return body as T;
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    const d = Array.isArray(e.details)
      ? (e.details as { msg?: string; loc?: string[] }[])
          .slice(0, 3)
          .map((x) => x.msg + (x.loc ? ` (${x.loc.join(" › ")})` : ""))
          .join("; ")
      : "";
    return d ? `${e.message} ${d}` : e.message;
  }
  return "Something went wrong.";
}
