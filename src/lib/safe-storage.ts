/**
 * Browser storage that never throws. Private windows, blocked storage and a full quota (QuotaExceededError)
 * all surface here as "not saved" instead of an exception, and anyone listening (the app shell) can tell the person.
 */
type Listener = (key: string, error: unknown) => void;
const listeners = new Set<Listener>();

function store(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export function storageGet(key: string): string | null {
  try { return store()?.getItem(key) ?? null; } catch { return null; }
}

/** Saves a value; returns false (and tells the listeners) when the browser refuses. */
export function storageSet(key: string, value: string): boolean {
  const s = store();
  if (!s) return false;
  try { s.setItem(key, value); return true; } catch (e) { for (const l of listeners) l(key, e); return false; }
}

export function storageRemove(key: string): void {
  try { store()?.removeItem(key); } catch { /* nothing to remove */ }
}

/** True for a full quota, across browsers (Safari and older Firefox use other names and codes). */
export const isQuotaError = (e: unknown): boolean =>
  e instanceof DOMException && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014);

/** Called when a save fails. Returns the unsubscribe function. */
export function onStorageWriteFail(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** The same storage in the shape zustand's persist middleware expects. */
export const safeStateStorage = { getItem: storageGet, setItem: (k: string, v: string) => { storageSet(k, v); }, removeItem: storageRemove };
