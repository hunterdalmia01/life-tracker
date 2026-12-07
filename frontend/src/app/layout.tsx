import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Life Tracker", template: "%s · Life Tracker" },
  description: "Track fitness, habits, money, food and gym workouts.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#151617",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Render every page per request so Next.js can add the CSP nonce (set in proxy.ts) to its scripts.
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}