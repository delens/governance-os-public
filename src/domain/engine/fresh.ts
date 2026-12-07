import type { ModelState } from "../types";

/** True while an own model is still the empty starter: nobody is named and no data, term, system, AI rule or issue has been added. */
export function isFreshOwnModel(m: ModelState): boolean {
  return m.kind === "own"
    && !(m.roles ?? []).some((r) => r.holder)
    && !(m.cdes ?? []).length
    && !(m.terms ?? []).length
    && !(m.systems ?? []).length
    && !(m.aiRules ?? []).length
    && !(m.dqIssues ?? []).length;
}

/**
 * Whether the output pages (Review, Committee pack, Report, AI data rules) have something to show: the demo and the
 * finished example always do; an own model after at least one system and one named person.
 */
export function setupDone(m: ModelState): boolean {
  return m.kind !== "own" || ((m.systems ?? []).length > 0 && (m.roles ?? []).some((r) => r.holder));
}
