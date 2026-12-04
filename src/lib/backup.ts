import type { ModelState } from "@/domain/types";

/** Where the browser remembers the last time the model was saved to a file. Only the version and the date: no model content. */
export const BACKUP_KEY = "govos-last-file-save";
/** A person is reminded after this many changes that exist only in the browser. */
export const BACKUP_NUDGE_CHANGES = 10;
/** ...or when any change is older than this many days since the last file. */
export const BACKUP_NUDGE_DAYS = 14;

export interface BackupRecord { version: number; at: string }
export interface BackupStatus {
  /** Changes made since the last file was saved (all of them if none was). */
  changes: number;
  lastSaved: string | null;
  /** True when the person should be reminded that the work lives only in this browser. */
  nudge: boolean;
  /** One plain sentence for the button's tooltip. */
  message: string;
}

export function readBackup(storage: Pick<Storage, "getItem"> = window.localStorage): BackupRecord | null {
  try {
    const raw = storage.getItem(BACKUP_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<BackupRecord>;
    return typeof r.version === "number" && typeof r.at === "string" ? { version: r.version, at: r.at } : null;
  } catch { return null; }
}

export function recordBackup(model: Pick<ModelState, "version">, now: Date = new Date(), storage: Pick<Storage, "setItem"> = window.localStorage): BackupRecord {
  const r = { version: model.version, at: now.toISOString() };
  try { storage.setItem(BACKUP_KEY, JSON.stringify(r)); } catch { /* storage full or blocked: the reminder simply stays on */ }
  return r;
}

export function backupStatus(model: Pick<ModelState, "version" | "kind">, record: BackupRecord | null, now: Date = new Date()): BackupStatus {
  // A record from a higher version belongs to another model (a file was opened or the model was replaced): ignore it.
  const usable = record && record.version <= model.version ? record : null;
  const changes = usable ? model.version - usable.version : model.version;
  const days = usable ? Math.floor((now.getTime() - new Date(usable.at).getTime()) / 86_400_000) : null;
  const own = model.kind === "own";
  const nudge = own && (changes >= BACKUP_NUDGE_CHANGES || (changes > 0 && days !== null && days >= BACKUP_NUDGE_DAYS));
  const since = usable ? `since you last saved a file (${usable.at.slice(0, 10)})` : "and none has been saved to a file yet";
  const message = `${changes} change${changes === 1 ? "" : "s"} ${since}. Your model lives only in this browser, so a file is your backup. No account needed.`;
  return { changes, lastSaved: usable?.at ?? null, nudge, message };
}
