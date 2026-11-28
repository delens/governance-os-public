import { useEffect, useState } from "react";
import type { DiagnosticPayload } from "@/domain/engine/from-answers";

/**
 * A /try result waiting to become a workspace. Kept in localStorage (not only the tab's
 * sessionStorage) so it survives a sign-in link opened in a new tab.
 */
const KEY = "govos-pending-diagnostic";
const SESSION_KEY = "govos-public-diagnostic";
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 14;

type Stored = DiagnosticPayload & { savedAt?: string };

function valid(x: unknown): x is Stored {
  if (!x || typeof x !== "object") return false;
  const a = (x as { answers?: unknown }).answers;
  return !!a && typeof a === "object" && Object.keys(a).length > 0;
}

export function savePendingDiagnostic(p: DiagnosticPayload): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ answers: p.answers, notes: p.notes ?? {}, confidence: p.confidence ?? {}, savedAt: new Date().toISOString() }));
  } catch { /* storage full or blocked: the session copy still works in this tab */ }
}

export function readPendingDiagnostic(): DiagnosticPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as unknown;
      const age = valid(p) && p.savedAt ? Date.now() - Date.parse(p.savedAt) : 0;
      if (valid(p) && age < MAX_AGE_MS) return { answers: p.answers, notes: p.notes ?? {}, confidence: p.confidence ?? {} };
    }
    const s = sessionStorage.getItem(SESSION_KEY);
    if (s) {
      const p = JSON.parse(s) as unknown;
      if (valid(p)) return { answers: p.answers, notes: p.notes ?? {}, confidence: p.confidence ?? {} };
    }
  } catch { /* unreadable: treat as none */ }
  return null;
}

export function clearPendingDiagnostic(): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch { /* ignore */ }
}

/** Read the saved /try result after mount (storage is browser-only). */
export function usePendingDiagnostic(): [DiagnosticPayload | null, () => void] {
  const [p, setP] = useState<DiagnosticPayload | null>(null);
  useEffect(() => { setP(readPendingDiagnostic()); }, []);
  return [p, () => { clearPendingDiagnostic(); setP(null); }];
}

