"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppContext";
import { Icon } from "@/components/ui/Icon";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { NavItem } from "@/lib/types";
import s from "./shell.module.css";

export function hrefFor(n: NavItem): string {
  if (n.kind === "customize") return "/customize";
  if (n.kind === "admin") return "/admin";
  return `/m/${n.module}`;
}

export function visibleNav(nav: NavItem[], isAdmin: boolean): NavItem[] {
  return nav.filter((n) => n.enabled && (n.kind !== "admin" || isAdmin));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { config, me, viewing, acting, openAccount, confirmLeave } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false); // mobile drawer
  const [expanded, setExpanded] = useState(false); // tablet rail

  const nav = visibleNav(config.navigation, me.role === "super_admin");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  async function signOut() {
    if (!confirmLeave()) return;
    await openAccount(null).catch(() => undefined);
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const links = (
    <ul className={s.nav}>
      {nav.map((n) => {
        const href = hrefFor(n);
        const active = path === href;
        return (
          <li key={n.key}>
            <Link href={href} className={s.link} aria-current={active ? "page" : undefined} title={n.label}
              onClick={(e) => {
                if (href !== path && !confirmLeave()) return e.preventDefault();
                setOpen(false);
              }}>
              <Icon name={n.icon} />
              <span className={s.text}>{n.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className={s.app} data-expanded={expanded || undefined}>
      {/* Mobile top bar */}
      <header className={s.topbar}>
        <button className={s.burger} aria-label="Open menu" aria-expanded={open} aria-controls="drawer" onClick={() => setOpen(true)}>
          <Icon name="menu" />
        </button>
        <span className={s.title}>{config.app_title}</span>
      </header>

      {/* Sidebar: full on desktop, icon rail on tablet, drawer on mobile */}
      <aside id="drawer" className={s.side} data-open={open || undefined} aria-label="Main navigation">
        <div className={s.sidehead}>
          <span className={s.logo} aria-hidden>LT</span>
          <span className={s.text + " " + s.brand}>{config.app_title}</span>
          <button className={s.close} aria-label="Close menu" onClick={() => setOpen(false)}>
            <Icon name="close" />
          </button>
        </div>
        <nav>{links}</nav>
        <div className={s.foot}>
          <button className={s.rail} onClick={() => setExpanded((v) => !v)} aria-label={expanded ? "Collapse menu" : "Expand menu"} aria-pressed={expanded}>
            <Icon name="chev" />
            <span className={s.text}>{expanded ? "Collapse" : "Expand"}</span>
          </button>
          <div className={s.user}>
            <span className={s.text}>
              <b>{me.display_name || me.email}</b>
              <small>{me.role === "super_admin" ? "Super admin" : "Member"}</small>
            </span>
          </div>
          <button className={s.link} onClick={signOut}>
            <Icon name="logout" />
            <span className={s.text}>Sign out</span>
          </button>
        </div>
      </aside>
      {open ? <div className={s.scrim} onClick={() => setOpen(false)} aria-hidden /> : null}

      <main className={s.main} id="main">
        {acting ? (
          <div className={s.acting} role="status">
            <span>
              Viewing <b>{viewing.display_name || viewing.email}</b>&apos;s account. Everything you add is saved to their account.
            </span>
            <button className="btn small" onClick={() => openAccount(null)}>Back to my account</button>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
