"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthCard } from "@/components/ui/AuthCard";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 10) return setError("Use at least 10 characters.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError("This reset link has expired. Request a new one.");
    router.replace("/");
  }

  return (
    <AuthCard title="Choose a new password">
      <form className="stack" onSubmit={onSubmit}>
        <label className="label">
          New password
          <input className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button className="btn primary" type="submit" disabled={busy || !password}>{busy ? "Saving…" : "Save password"}</button>
      </form>
    </AuthCard>
  );
}
