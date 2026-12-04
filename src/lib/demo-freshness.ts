/**
 * Which edition of the Halvard demo this browser saved. Kept in its own localStorage key so the
 * model type does not change: a demo saved before the current edition shows a one-click refresh.
 */
/** Bump whenever the demo data changes, so browsers holding an older copy are offered a refresh. */
export const DEMO_EDITION = "2026-12-05.2";
export const DEMO_EDITION_LABEL = "5 December 2026";
const KEY = "govos-demo-edition";
const STATE_KEY = "govos-state-v1";

const store = (): Storage | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};

/** Record that the demo in this browser is the current edition (fresh load, reset, or "keep mine"). */
export function markDemoCurrent(): void {
  try { store()?.setItem(KEY, DEMO_EDITION); } catch { /* storage full or blocked: the banner may show again */ }
}

/** Call before the saved state is read: a browser with nothing saved starts on the current demo. */
export function noteDemoBaseline(): void {
  const s = store();
  if (!s) return;
  try { if (!s.getItem(STATE_KEY)) s.setItem(KEY, DEMO_EDITION); } catch { /* ignore */ }
}

/** True when this browser holds a demo saved under an older edition. */
export function demoIsStale(isDemo: boolean): boolean {
  if (!isDemo) return false;
  const s = store();
  if (!s) return false;
  try { return s.getItem(STATE_KEY) !== null && s.getItem(KEY) !== DEMO_EDITION; } catch { return false; }
}
