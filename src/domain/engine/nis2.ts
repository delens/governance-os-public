import type { DataSystem, ModelState, Nis2Answer, Nis2Incident, Nis2MeasureField, SystemSupplier } from "../types";
import { NIS2_MEASURES } from "../types";
import { newId } from "./ids";
import { nis2Concerns } from "./registers";

/*
 * NIS2 in one place. The traffic light in the committee pack, the line in the steering report and the counts on the
 * Registers page all read these functions, so they cannot disagree.
 *
 * Red: something that must be fixed now (no owner, no tested recovery, a restore test older than 12 months).
 * Amber: something to complete (an Article 21 measure that is a no or not known, a system not yet assessed).
 */

export type Nis2Light = "red" | "amber" | "green" | "none";

export const nis2InScope = (m: ModelState): DataSystem[] => (m.systems ?? []).filter((s) => s.nis2Status === "may-be-in-scope");
export const nis2NotAssessed = (m: ModelState): DataSystem[] => (m.systems ?? []).filter((s) => (s.nis2Status ?? "not-assessed") === "not-assessed");

export const measureAnswer = (s: DataSystem, field: Nis2MeasureField): Nis2Answer => s[field] ?? "unknown";

/** The Article 21 measures a system possibly in scope has not confirmed: the answer is no or not known. Systems out of scope or not assessed have none. */
export function measureGaps(s: DataSystem): { field: Nis2MeasureField; label: string; answer: Nis2Answer; critical: boolean }[] {
  if (s.nis2Status !== "may-be-in-scope") return [];
  return NIS2_MEASURES.map((x) => ({ field: x.field, label: x.label, answer: measureAnswer(s, x.field), critical: x.critical })).filter((x) => x.answer !== "yes");
}

/** "access control and MFA (no), encryption (not known)". */
export const measureGapText = (s: DataSystem, criticalOnly = false): string =>
  measureGaps(s).filter((x) => x.critical || !criticalOnly).map((x) => `${x.label.charAt(0).toLowerCase()}${x.label.slice(1)} (${x.answer === "no" ? "no" : "not known"})`).join(", ");

/** A supplier review counts for this long. */
export const SUPPLIER_REVIEW_MAX_DAYS = 365;

export type SupplierReview = "reviewed" | "never" | "old";
export function supplierReview(sup: SystemSupplier, now = Date.now()): SupplierReview {
  const t = whenMs(sup.securityReviewedOn, true);
  if (t === null) return "never";
  return now - t > SUPPLIER_REVIEW_MAX_DAYS * 86400000 ? "old" : "reviewed";
}

/** The suppliers of a system possibly in scope whose security has not been reviewed in the last 12 months, in plain words. Empty for other systems. */
export function supplierGaps(s: DataSystem, now = Date.now()): string[] {
  if (s.nis2Status !== "may-be-in-scope") return [];
  return (s.suppliers ?? []).filter((x) => x.name.trim()).flatMap((x) => {
    const st = supplierReview(x, now);
    return st === "reviewed" ? [] : [`${x.name.trim()}: security ${st === "never" ? "not reviewed" : "review older than 12 months"}`];
  });
}

/** Everything a system possibly in scope still has to complete, in plain words: the red concerns first, then the measures, then its suppliers. Empty for other systems. */
export function nis2SystemGaps(s: DataSystem, now = Date.now()): string[] {
  if (s.nis2Status !== "may-be-in-scope") return [];
  return [...nis2Concerns(s, now), ...measureGaps(s).map((x) => `${x.label} ${x.answer === "no" ? "is missing" : "is not known"}`), ...supplierGaps(s, now)];
}

/** Spreadsheet cell for suppliers: "SAP SE | 2026-03-01; Plant integrator". */
export const formatSuppliers = (list: SystemSupplier[]): string => list.filter((x) => x.name.trim()).map((x) => (x.securityReviewedOn ? `${x.name.trim()} | ${x.securityReviewedOn}` : x.name.trim())).join("; ");

/** Reads the cell written by formatSuppliers. A date that is not a date is reported and left out. */
export function parseSuppliers(cell: string, normDate: (v: string) => string | null): { suppliers: SystemSupplier[]; warnings: string[] } {
  const suppliers: SystemSupplier[] = []; const warnings: string[] = [];
  for (const part of cell.split(";").map((x) => x.trim()).filter(Boolean)) {
    const [name, date] = part.split("|").map((x) => x.trim());
    if (!name) continue;
    const d = date ? normDate(date) : "";
    if (d === null) warnings.push(`Review date "${date}" for supplier "${name}" is not a date, so the supplier counts as not reviewed.`);
    suppliers.push(d ? { name, securityReviewedOn: d } : { name });
  }
  return { suppliers, warnings };
}

/** Every supplier of every system possibly in scope, with the systems it serves and where its review stands. One row per supplier name. */
export function nis2Suppliers(m: ModelState, now = Date.now()): { name: string; systems: string[]; state: SupplierReview; reviewedOn: string }[] {
  const by = new Map<string, { name: string; systems: string[]; state: SupplierReview; reviewedOn: string }>();
  for (const s of nis2InScope(m)) {
    for (const x of s.suppliers ?? []) {
      const name = x.name.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const state = supplierReview(x, now);
      const cur = by.get(key);
      if (!cur) by.set(key, { name, systems: [s.name], state, reviewedOn: x.securityReviewedOn ?? "" });
      else { cur.systems.push(s.name); if (state !== "reviewed") { cur.state = state; cur.reviewedOn = x.securityReviewedOn ?? ""; } }
    }
  }
  return [...by.values()];
}

// ---- incidents

export const nis2Incidents = (m: ModelState): Nis2Incident[] => m.nis2Incidents ?? [];

export function newNis2Incident(): Nis2Incident {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return { id: newId("inc"), title: "New incident", detectedOn: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`, systemIds: [], significant: false, earlyWarningOn: "", notifiedOn: "", finalReportOn: "" };
}

const WHEN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
/** "2026-11-20T08:30" to milliseconds in local time. A plain date means the start of that day, or the end of it when it is a day-only date for something done by a deadline. */
export function whenMs(v: string | undefined, endOfDayIfDateOnly = false): number | null {
  const x = WHEN.exec((v ?? "").trim());
  if (!x) return null;
  const [, y, mo, d, hh, mm] = x;
  const t = hh === undefined ? new Date(+y!, +mo! - 1, +d!, endOfDayIfDateOnly ? 23 : 0, endOfDayIfDateOnly ? 59 : 0, endOfDayIfDateOnly ? 59 : 0).getTime() : new Date(+y!, +mo! - 1, +d!, +hh, +mm!).getTime();
  return Number.isNaN(t) ? null : t;
}

export type IncidentStepKey = "earlyWarningOn" | "notifiedOn" | "finalReportOn";
export const INCIDENT_STEPS: { key: IncidentStepKey; label: string; deadline: string; hours?: number; months?: number }[] = [
  { key: "earlyWarningOn", label: "Early warning", deadline: "24 hours", hours: 24 },
  { key: "notifiedOn", label: "Incident notification", deadline: "72 hours", hours: 72 },
  { key: "finalReportOn", label: "Final report", deadline: "1 month", months: 1 },
];

/** When a step is due: 24 hours, 72 hours or one calendar month after detection. */
export function stepDue(i: Nis2Incident, step: (typeof INCIDENT_STEPS)[number]): number | null {
  // A plain date for the detection leaves the hour unknown, so the deadline runs from the end of that day (the benefit of the doubt).
  const t = whenMs(i.detectedOn, true);
  if (t === null) return null;
  if (step.hours) return t + step.hours * 3600000;
  const d = new Date(t);
  d.setMonth(d.getMonth() + (step.months ?? 0));
  return d.getTime();
}

export type StepState = "not-required" | "done" | "done-late" | "overdue" | "due";
export interface StepStatus { key: IncidentStepKey; label: string; deadline: string; due: number | null; doneOn: string; state: StepState }

/** Where each of the three reports stands. Only a significant incident has to be reported; a minor one has no deadlines. */
export function incidentSteps(i: Nis2Incident, now = Date.now()): StepStatus[] {
  return INCIDENT_STEPS.map((s) => {
    const due = stepDue(i, s);
    const doneOn = i[s.key] ?? "";
    const done = whenMs(doneOn, true);
    const state: StepState = !i.significant ? "not-required"
      : done !== null ? (due !== null && done > due ? "done-late" : "done")
        : due !== null && now > due ? "overdue" : "due";
    return { key: s.key, label: s.label, deadline: s.deadline, due, doneOn, state };
  });
}

/** The reports of a significant incident that are past their deadline and not sent. */
export const incidentOverdue = (i: Nis2Incident, now = Date.now()): StepStatus[] => incidentSteps(i, now).filter((s) => s.state === "overdue");

/** What one incident still lacks, in plain words. A report that is not yet due is not a gap; one past its deadline is. */
export function incidentGaps(i: Nis2Incident, now = Date.now()): string[] {
  const out: string[] = [];
  if (whenMs(i.detectedOn) === null) out.push("the date and time it was detected");
  if (!i.systemIds.length) out.push("the systems affected");
  for (const s of incidentOverdue(i, now)) out.push(`the ${s.label.toLowerCase()}, due within ${s.deadline} of detection`);
  const d = whenMs(i.detectedOn);
  for (const s of incidentSteps(i, now)) {
    const done = whenMs(s.doneOn);
    if (d !== null && done !== null && done < d) out.push(`a date for the ${s.label.toLowerCase()} after the incident was detected`);
  }
  return out;
}

export interface Nis2Overview {
  light: Nis2Light;
  what: string;
  /** Systems marked "may be in scope". */
  inScope: number;
  notAssessed: number;
  /** Systems in scope with at least one gap (red or amber). */
  systemsWithGaps: number;
  red: string[];
  amber: string[];
  /** Suppliers of systems in scope whose security review is missing or older than 12 months. */
  suppliersToReview: number;
  /** Incidents in the register, how many are significant, and how many of those are past a reporting deadline. */
  incidents: number;
  significant: number;
  overdueIncidents: number;
}

const names = (xs: string[], max = 3) => (xs.length > max ? `${xs.slice(0, max).join(", ")} and ${xs.length - max} more` : xs.join(", "));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The same numbers in one plain sentence, for the pack and the report. Empty when there is nothing to count. */
export function nis2Facts(o: Nis2Overview): string {
  if (o.light === "none") return "";
  const parts = [
    o.inScope ? `${plural(o.inScope, "system", "systems")} possibly in scope, ${o.systemsWithGaps ? `${o.systemsWithGaps} with something to complete` : "none with anything to complete"}` : "no system marked as possibly in scope",
    `${plural(o.suppliersToReview, "supplier", "suppliers")} to review`,
    o.incidents ? `${plural(o.incidents, "incident", "incidents")} logged (${o.significant} significant, ${o.overdueIncidents ? `${o.overdueIncidents} past a reporting deadline` : "none past a reporting deadline"})` : "no incident logged",
  ];
  return `${parts.join("; ")}.`;
}

/** The one NIS2 verdict: light and sentence for the pack, the report and the registers. */
export function nis2Overview(m: ModelState, now = Date.now()): Nis2Overview {
  const systems = m.systems ?? [];
  const inScope = nis2InScope(m);
  const open = nis2NotAssessed(m);
  const redSystems = systems.filter((s) => nis2Concerns(s, now).length > 0);
  const amberSystems = inScope.filter((s) => measureGaps(s).some((x) => x.critical));
  const red: string[] = redSystems.map((s) => `${s.name} (${nis2Concerns(s, now).join(", ")})`);
  const amber: string[] = amberSystems.map((s) => `${s.name} (${measureGapText(s, true)})`);
  const systemsWithGaps = inScope.filter((s) => nis2SystemGaps(s, now).length > 0).length;
  const incidents = nis2Incidents(m);
  const late = incidents.filter((i) => incidentOverdue(i, now).length > 0);
  const lateText = late.map((i) => `${i.title} (${incidentOverdue(i, now).map((s) => s.label.toLowerCase()).join(", ")})`);
  const supplierSystems = inScope.filter((s) => supplierGaps(s, now).length > 0);
  const suppliersToReview = nis2Suppliers(m, now).filter((x) => x.state !== "reviewed").length;
  const supplierText = supplierSystems.map((s) => `${s.name} (${supplierGaps(s, now).join("; ")})`);
  const base = { suppliersToReview, inScope: inScope.length, notAssessed: open.length, systemsWithGaps, red: [...red, ...lateText], amber, incidents: incidents.length, significant: incidents.filter((i) => i.significant).length, overdueIncidents: late.length };
  if (!systems.length && !incidents.length) return { ...base, light: "none", what: "No systems in the catalogue yet, so recovery cannot be checked." };
  const notAssessed = (tail: string) => (open.length ? ` ${plural(open.length, "system", "systems")} ${tail}` : "");
  const measuresText = amber.length ? `Article 21 measures missing or not known: ${names(amber)}.` : "";
  const suppliersText = supplierSystems.length ? `Supplier security not reviewed in the last 12 months: ${names(supplierText)}.` : "";
  if (red.length || late.length) {
    const parts = [
      red.length ? `Possibly in NIS2 scope with a gap: ${names(red)}.` : "",
      late.length ? `Significant incident past a reporting deadline: ${names(lateText)}.` : "",
      measuresText, suppliersText,
    ].filter(Boolean);
    return { ...base, light: "red", what: `${parts.join(" ")}${notAssessed("not assessed.")}` };
  }
  if (amber.length || supplierSystems.length || open.length) {
    const parts = [measuresText, suppliersText].filter(Boolean);
    return { ...base, light: "amber", what: parts.length ? `${parts.join(" ")}${notAssessed("not yet assessed for NIS2.")}` : `${plural(open.length, "system", "systems")} not yet assessed for NIS2.` };
  }
  const tail = incidents.length ? ` ${plural(base.significant, "significant incident", "significant incidents")} of ${incidents.length} logged, none past a reporting deadline.` : "";
  return { ...base, light: "green", what: `${inScope.length ? "Every system possibly in NIS2 scope has an owner, a recovery test in the last 12 months, its Article 21 measures confirmed and its suppliers reviewed." : "No system is marked as possibly in NIS2 scope."}${tail}` };
}
