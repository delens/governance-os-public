import { useEffect, useState } from "react";

export type ViewMode = "cards" | "table";

/** Cards or a compact table, remembered per list in this browser. Phones always get cards. */
export function useViewMode(key: string): [ViewMode, (v: ViewMode) => void] {
  const storageKey = `govos:view:${key}`;
  const [mode, setMode] = useState<ViewMode>("cards");
  useEffect(() => {
    try { const v = localStorage.getItem(storageKey); if (v === "table" || v === "cards") setMode(v); } catch { /* storage blocked */ }
  }, [storageKey]);
  const set = (v: ViewMode) => { setMode(v); try { localStorage.setItem(storageKey, v); } catch { /* storage blocked */ } };
  return [mode, set];
}
