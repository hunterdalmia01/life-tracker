"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "@/components/AppContext";
import { hrefFor, visibleNav } from "@/components/AppShell";

/** Home: open the first enabled menu item from the config. */
export default function Home() {
  const { config, me } = useApp();
  const router = useRouter();
  useEffect(() => {
    const first = visibleNav(config.navigation, me.role === "super_admin")[0];
    router.replace(first ? hrefFor(first) : "/customize");
  }, [config, me, router]);
  return <div className="skeleton" aria-busy="true" />;
}
