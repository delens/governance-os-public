import type { ModelState } from "../types";

/** One field an update would change, as the person sees it in the spreadsheet. */
export interface FieldChange { column: string; from: string; to: string }
/** What a sheet row would change on a record that already exists (matched by name). */
export interface UpdatePlan { id: string; name: string; row: number; changes: FieldChange[]; patch: Record<string, unknown> }

type Named = { id: string; name?: string; title?: string; recordClass?: string };

/** The name behind an id (role, system, data element, term, register record, rule), or null. */
export function idName(m: ModelState, id: string): string | null {
  const pools: (Named[] | undefined)[] = [m.roles, m.systems, m.cdes, m.terms, m.processingActivities, m.retentionRules as unknown as Named[], m.reports, m.documents as unknown as Named[], m.dqRules, m.masterEntities, m.codeLists];
  for (const p of pools) { const hit = p?.find((x) => x.id === id); if (hit) return hit.name ?? hit.title ?? hit.recordClass ?? null; }
  return null;
}

const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/** Equality that ignores order in lists and treats null, undefined, "" and an empty list alike. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (empty(a) && empty(b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    // Lists of records (such as key attributes) compare in full and in order; lists of ids or names compare as sets.
    if ([...a, ...b].some((x) => x !== null && typeof x === "object")) return JSON.stringify(a) === JSON.stringify(b);
    return JSON.stringify(a.map(String).sort()) === JSON.stringify(b.map(String).sort());
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

/** A value for the preview: names instead of ids, yes/no, lists joined. */
export function describeValue(m: ModelState, v: unknown): string {
  if (empty(v)) return "(empty)";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (Array.isArray(v)) return v.map((x) => describeValue(m, x)).join(", ");
  if (typeof v === "string") return idName(m, v) ?? (v.length > 90 ? `${v.slice(0, 87)}…` : v);
  if (typeof v === "object" && typeof (v as { name?: unknown }).name === "string") return (v as { name: string }).name;
  if (typeof v === "object") { const s = JSON.stringify(v); return s.length > 90 ? `${s.slice(0, 87)}…` : s; }
  return String(v);
}

/** Top-level keys whose value differs between two records. */
export function changedKeys(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !sameValue(a[k], b[k]));
}

/** Why a row that matches an existing record is skipped while updating is off. One sentence, so the notes group it. */
export const EXISTING_REASON = "Already in the model. Turn on \u201cUpdate existing\u201d to change them.";

/** Total fields an update would change, for "3 to update (5 fields changed)". */
export const fieldCount = (updates: UpdatePlan[]) => updates.reduce((n, u) => n + u.changes.length, 0);
