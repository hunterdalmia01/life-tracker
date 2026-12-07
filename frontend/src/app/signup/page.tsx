"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/ui/AuthCard";
import { supabaseBrowser } from "@/lib/supabase/client";

function passwordProblem(p: string): string | null {
  if (p.length < 10) return "Use at least 10 characters.";
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p)) return "Mix upper- and lower-case letters and a number.";
  return null;
}

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    const { error } = await supabaseBrowser().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim().slice(0, 80) }, emailRedirectTo: `${site}/auth/callback` },
    });
    setBusy(false);
    if (error) return setError(error.message);
    setSent(true);
  }

  if (sent) {
    return (
      <AuthCard title="Check your email" subtitle={`We sent a confirmation link to ${email}. Open it to finish creating your account.`}>
        <Link className="btn dark" href="/login">Back to sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Create account" subtitle="Each person gets their own private account." footer={<span>Have an account? <Link href="/login">Sign in</Link></span>}>
      <form className="stack" onSubmit={onSubmit} noValidate>
        <label className="label">
          Your name
          <input className="input" autoComplete="name" maxLength={80} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="label">
          Email
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="label">
          Password
          <input className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="pw-hint" />
          <span id="pw-hint" className="note">At least 10 characters, with upper- and lower-case letters and a number.</span>
        </label>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button className="btn primary" type="submit" disabled={busy || !name || !email || !password}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>
    </AuthCard>
  );
}
