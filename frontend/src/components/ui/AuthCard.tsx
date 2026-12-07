import Link from "next/link";
import styles from "./auth.module.css";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className={styles.wrap}>
      <div className={styles.brand}>
        <span className={styles.logo} aria-hidden>LT</span>
        <span>Life Tracker</span>
      </div>
      <section className={styles.card} aria-labelledby="auth-title">
        <h1 id="auth-title">{title}</h1>
        {subtitle ? <p className="note">{subtitle}</p> : null}
        {children}
      </section>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
      <p className={styles.legal}>
        <Link href="/login">Sign in</Link> · <Link href="/signup">Create account</Link>
      </p>
    </main>
  );
}
