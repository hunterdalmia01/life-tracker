"use client";

import { useState } from "react";
import { AuthCard } from "@/components/ui/AuthCard";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    await supabaseBrowser().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${site}/auth/callback?next=/reset-password`,
    });
    // Always show the same message so the form can't be used to check which emails exist.
    setBusy(false);
    setDone(true);
  }

  return (
    <AuthCard title="Reset password" subtitle="We'll email you a link to choose a new password.">
      {done ? (
        <p className="okmsg" role="status">If an account exists for {email}, a reset link is on its way.</p>
      ) : (
        <form className="stack" onSubmit={onSubmit}>
          <label className="label">
            Email
            <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn primary" type="submit" disabled={busy || !email}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
    </AuthCard>
  );
}
