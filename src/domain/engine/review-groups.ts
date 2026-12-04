/**
 * Review at scale: after a bulk import, hundreds of findings share one pattern ("CDE "X" has no accountable owner").
 * Group findings of the same severity and pattern so the list stays readable; one-offs stay as they are.
 */
import type { Weakness } from "../types";

/** Groups start at this many findings with the same pattern. */
export const GROUP_MIN = 4;

export type ReviewItem =
  | { kind: "one"; w: Weakness }
  | { kind: "group"; key: string; title: string; names: string[]; items: Weakness[] };

/** The finding's title with the named thing taken out: `CDE "Customer Id 3" has no data steward` → `CDE … has no data steward`. */
export function findingPattern(w: Weakness): { key: string; title: string; name: string | null } {
  const m = /"([^"]+)"/.exec(w.title);
  const title = w.title.replace(/"[^"]*"/g, "…").replace(/\(\d+%\)/g, "").replace(/\s+/g, " ").trim();
  return { key: `${w.severity}|${w.category}|${title}`, title, name: m ? m[1]! : null };
}

/** Keep the original order; a group sits where its first finding was. */
export function groupFindings(list: Weakness[], min = GROUP_MIN): ReviewItem[] {
  const byKey = new Map<string, Weakness[]>();
  for (const w of list) {
    const p = findingPattern(w);
    if (!p.name) continue;
    const arr = byKey.get(p.key) ?? [];
    arr.push(w);
    byKey.set(p.key, arr);
  }
  const out: ReviewItem[] = [];
  const placed = new Set<string>();
  for (const w of list) {
    const p = findingPattern(w);
    const same = p.name ? byKey.get(p.key)! : [];
    if (same.length >= min) {
      if (placed.has(p.key)) continue;
      placed.add(p.key);
      out.push({ kind: "group", key: p.key, title: p.title, names: same.map((x) => findingPattern(x).name!), items: same });
    } else out.push({ kind: "one", w });
  }
  return out;
}

/** "Customer Id 3, Batch Code 7, Lot Status 12 and 129 more". */
export function namesLine(names: string[], show = 3): string {
  if (names.length <= show) return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${names.slice(0, show).join(", ")} and ${names.length - show} more`;
}
