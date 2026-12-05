import type { Control, ModelState } from "../types";

/** Days between two runs a control's frequency implies. Event-driven and continuous controls are sampled quarterly. */
export function controlIntervalDays(frequency: string): number {
  switch (frequency) {
    case "Daily": return 1;
    case "Weekly": return 7;
    case "Monthly": return 31;
    case "Quarterly": return 92;
    case "Semi-annual": return 183;
    case "Annually": return 366;
    default: return 92;
  }
}

export type ControlState = "effective" | "partly" | "failing" | "overdue" | "untested";
export interface ControlStatus { state: ControlState; label: string; bad: boolean }

/** Where a control stands: never tested, overdue for its next run (a quarter of its interval as grace), or what its last test found. */
export function controlStatus(c: Control, now = Date.now()): ControlStatus {
  if (!c.lastTested || Number.isNaN(Date.parse(c.lastTested))) return { state: "untested", label: "Not tested yet", bad: true };
  const age = (now - Date.parse(c.lastTested)) / 86400000;
  const grace = Math.max(3, controlIntervalDays(c.frequency) * 1.25);
  if (age > grace) return { state: "overdue", label: `Overdue · last ${c.lastTested}`, bad: true };
  if (c.testResult === "not effective") return { state: "failing", label: `Not effective · ${c.lastTested}`, bad: true };
  if (c.testResult === "partly effective") return { state: "partly", label: `Partly effective · ${c.lastTested}`, bad: true };
  return { state: "effective", label: `Effective · ${c.lastTested}`, bad: false };
}

/** Counts per state, for the summary above the control list. */
export function controlTestingSummary(m: Pick<ModelState, "controls">, now = Date.now()): Record<ControlState, number> {
  const out: Record<ControlState, number> = { effective: 0, partly: 0, failing: 0, overdue: 0, untested: 0 };
  for (const c of m.controls) out[controlStatus(c, now).state] += 1;
  return out;
}
