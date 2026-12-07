"use client";

import { use } from "react";
import { useApp } from "@/components/AppContext";
import { ChecklistModule } from "@/components/modules/ChecklistModule";
import { LogModule } from "@/components/modules/LogModule";
import { OverviewModule } from "@/components/modules/OverviewModule";

/** Renders whatever module the config defines for this key. No module is hard-coded. */
export default function ModulePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const { config } = useApp();
  const mod = config.modules[key];
  if (!mod) {
    return (
      <div className="card stack">
        <h1>Not found</h1>
        <p className="note">This menu item no longer exists. Pick another one from the menu.</p>
      </div>
    );
  }
  switch (mod.type) {
    case "checklist":
      return <ChecklistModule key={key} mod={mod} />;
    case "log":
    case "workout":
      return <LogModule key={key} mod={mod} />;
    case "overview":
      return <OverviewModule key={key} mod={mod} />;
  }
}
