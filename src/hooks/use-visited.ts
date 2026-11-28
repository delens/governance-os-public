import { useEffect, useState } from "react";

export const HIDDEN_KEY = "govos-intro-hidden";
export const VISITED_KEY = "govos-visited";

export function readSet(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}
export function writeSet(key: string, v: string[]) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage may be blocked */ }
}

/** Paths the person has opened at least once in this browser. */
export function useVisited(): string[] {
  const [v, setV] = useState<string[]>([]);
  useEffect(() => { setV(readSet(VISITED_KEY)); }, []);
  return v;
}

