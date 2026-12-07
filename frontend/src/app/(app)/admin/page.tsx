"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppContext";
import { api, errorText } from "@/lib/api";

interface UserRow {
  id: string;
  email: string | null;
  display_name: string;
  role: string;
  created_at: string | null;
}
interface AuditRow {
  action: string;
  resource: string;
  created_at: string | null;
}

/** Super admin: open any user's account to add their data in every menu. */
export default function AdminPage() {
  const { me, viewing, openAccount } = useApp();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [audit, setAudit] = useState<AuditRow[]>([]);

  useEffect(() => {
    if (me.role !== "super_admin") return;
    const t = setTimeout(() => {
      api<UserRow[]>(`/api/v1/admin/users?q=${encodeURIComponent(q)}`).then(setUsers).catch((e) => setError(errorText(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [q, me.role]);

  const showAudit = me.role === "super_admin" && viewing.id !== me.id;
  useEffect(() => {
    if (!showAudit) return;
    let alive = true;
    api<AuditRow[]>(`/api/v1/admin/audit?user_id=${viewing.id}&limit=20`)
      .then((r) => alive && setAudit(r))
      .catch(() => alive && setAudit([]));
    return () => {
      alive = false;
    };
  }, [viewing.id, showAudit]);

  if (me.role !== "super_admin") {
    return (
      <div className="card stack">
        <h1>Users</h1>
        <p className="note">Only a super admin can see this page.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <header className="pagehead">
        <h1>Users</h1>
        <p className="note">Open someone&apos;s account to log their workouts, food or anything else. Every change you make there is recorded in their audit trail.</p>
      </header>
      <section className="card stack">
        <label className="label">Search by name or email
          <input className="input" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Nitin" />
        </label>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <div className="tablewrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.id === viewing.id ? "cur" : ""}>
                  <td>{u.display_name || "—"}{u.id === me.id ? " (you)" : ""}</td>
                  <td>{u.email}</td>
                  <td>{u.role === "super_admin" ? "Super admin" : "Member"}</td>
                  <td>
                    {u.id === viewing.id ? (
                      <span className="chip">Open now</span>
                    ) : (
                      <button className="btn small dark" onClick={() => openAccount(u.id)}>
                        {u.id === me.id ? "Back to my account" : "Open account"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">New people join by signing up themselves, so each person has their own login. To make someone a super admin, change their role in the database (see the README).</p>
      </section>
      {showAudit && audit.length ? (
        <section className="card stack">
          <h2 className="sectionhead">Recent changes in {viewing.display_name || viewing.email}&apos;s account</h2>
          <ul className="items">
            {audit.map((a, i) => (
              <li key={i} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <span>{a.action}<small>{a.resource}</small></span>
                <small>{a.created_at ? new Date(a.created_at).toLocaleString("en-IN") : ""}</small>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
