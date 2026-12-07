import type { ModelState } from "../types";

const pad = (n: number) => String(n).padStart(2, "0");
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}/;

/** Today's date as 2026-12-07 in the viewer's local time. */
export function todayIso(now: number = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * True once a due, review or expiry date has fully passed: it is still on time during that day and late from the next one.
 * One rule for every register, so a review due today is never "overdue" in one place and "on time" in another.
 * A value that is not a date is never late.
 */
export function dayPassed(due: string, now: number = Date.now()): boolean {
  if (!due) return false;
  if (DAY_ONLY.test(due)) return due.slice(0, 10) < todayIso(now);
  const t = Date.parse(due);
  return !Number.isNaN(t) && t < now;
}

/** Open data-quality issues whose agreed deadline has fully passed. The one count behind "Past the deadline" on the overview and the report. */
export const issuesPastDeadline = (m: ModelState, now: number = Date.now()): number =>
  m.dqIssues.filter((i) => i.stage !== "Closed" && dayPassed(i.slaDue, now)).length;
