import type { ModelState } from "../types";
import type { ReportData } from "./report";
import type { TeamView } from "./team-view";
import { exposureByOwner } from "./cost";
import { aiRuleGaps } from "./ai-rules";
import { disposalOverdue, exceptionChecks, failingCdesOf, HIGH_STAKES, nis2Concerns, personalDataSystemsWithoutRecord, policyExceptions, processingActivities, recertificationOverdue, reportAssets, retentionRules } from "./registers";
import { recordGaps } from "./register-gaps";
import { controlStatus } from "./control-testing";

/** "Master data entity" → "master data entities", "Control" → "controls". */
export const pluralKind = (kind: string, n: number): string => {
  const k = /^[A-Z]{2}/.test(kind) ? kind : kind.charAt(0).toLowerCase() + kind.slice(1);
  if (n === 1) return `1 ${k}`;
  return `${n} ${/[^aeiou]y$/.test(k) ? `${k.slice(0, -1)}ies` : `${k}s`}`;
};

export interface PackDecision { what: string; why: string; who: string }

/**
 * What the committee is asked to decide, at most five: first an expired exception with high residual risk and a
 * control whose last test failed, then every vacant role that still answers for something (named with what it
 * blocks), then the open decisions from the report (sign-offs and the rest), in their order.
 */
export function packDecisions(m: ModelState, r: ReportData, tv: TeamView, max = 5): PackDecision[] {
  const out: PackDecision[] = [];
  const roleName = (id: string | null | undefined) => (id ? m.roles.find((x) => x.id === id)?.name : undefined);
  // Exposure the committee must act on comes first: an expired high-risk exception, then a control whose last test failed.
  for (const e of policyExceptions(m).filter((x) => x.residualRisk === "high" && exceptionChecks(x).includes("expired")))
    out.push({ what: `Renew or close the exception “${e.title}”`, why: `It ended on ${e.expiresOn.slice(0, 10)} and leaves a high risk; until you decide, the ${e.policy || "policy"} applies again.`, who: roleName(e.approverRoleId) ?? "Committee" });
  for (const c of m.controls.filter((x) => controlStatus(x).state === "failing"))
    out.push({ what: `Agree a fix for the control “${c.name}”`, why: `Its last test (${c.lastTested}) found it not effective.`, who: roleName(c.ownerRoleId) ?? "Committee" });
  for (const row of tv.rows) {
    const role = m.roles.find((x) => x.id === row.roleId);
    if (!role || role.holder) continue;
    const what = tv.kinds.filter((k) => (row.counts[k] ?? 0) > 0).map((k) => pluralKind(k, row.counts[k]!)).join(", ");
    const backup = role.backupRoleId ? m.roles.find((x) => x.id === role.backupRoleId) : undefined;
    out.push({
      what: `Fill the ${role.name} seat, or name a stand-in until it is filled`,
      why: `It is vacant${backup?.holder ? ` (backup: ${backup.name})` : " with no backup"} and answers for ${what}.`,
      who: "Committee",
    });
  }
  for (const d of r.decisions) {
    if (out.length >= max) break;
    out.push({ what: d.what, why: "", who: d.who });
  }
  return out.slice(0, max);
}

/** One sentence on the cost of poor data quality: the total, the change since the last close, the top three drivers and the owner with the largest share. */
export function packCostLine(m: ModelState, r: ReportData, money: (n: number) => string): string | null {
  const e = r.exposure;
  if (!e) return null;
  const since = r.sincePeriod?.exposure;
  const drivers = e.byDriver.slice(0, 3).map((d) => `${d.driver} (${money(d.cost)})`);
  const top = exposureByOwner(m, e)[0];
  const parts = [`Poor data quality costs an estimated ${money(e.total)} a month`];
  if (since && since.before !== since.now) parts[0] += `, ${since.now < since.before ? "down" : "up"} from ${money(since.before)} at ${r.sincePeriod!.since.label}`;
  let s = parts[0]!;
  if (drivers.length) s += `, mostly ${drivers.length > 1 ? `${drivers.slice(0, -1).join(", ")} and ${drivers.at(-1)}` : drivers[0]}`;
  s += ".";
  if (top && top.cost > 0) s += ` The largest share sits with ${top.ownerRoleId ? top.owner : "nobody (no owner)"}: ${money(top.cost)}.`;
  return s;
}

/** "none": nothing in the model to check yet, so neither a gap nor an all-clear. */
export type Light = "red" | "amber" | "green" | "none";
export interface RiskRow { area: string; light: Light; what: string }

/**
 * Critical reports and regulatory risk in a few lines, worked out from the registers, the quality rules and the AI rules.
 * Red is something to stop or fix now; amber is a gap to close; green says the check found nothing.
 */
export function regulatoryRisk(m: ModelState, now = Date.now()): RiskRow[] {
  const rows: RiskRow[] = [];
  const reps = reportAssets(m);
  const names = (xs: string[], max = 3) => (xs.length > max ? `${xs.slice(0, max).join(", ")} and ${xs.length - max} more` : xs.join(", "));
  const onRed = reps.filter((r) => r.status === "certified" && failingCdesOf(m, r).length > 0);
  const uncert = reps.filter((r) => HIGH_STAKES.includes(r.audience) && r.status !== "certified");
  const overdue = reps.filter((r) => recertificationOverdue(r, now));
  if (!reps.length) {
    rows.push({ area: "Critical reports", light: "none", what: "No reports in the register yet, so there is nothing to check. Add the reports that go to the board, a regulator or outsiders." });
  } else rows.push(onRed.length
    ? { area: "Critical reports", light: "red", what: `Certified on data below its minimum: ${names(onRed.map((r) => r.name))}.` }
    : { area: "Critical reports", light: "green", what: "No certified report rests on data below its minimum." });
  if (reps.length && (uncert.length || overdue.length))
    rows.push({ area: "Report certification", light: uncert.some((r) => r.audience !== "external") ? "red" : "amber", what: [uncert.length ? `Not certified for the board, a regulator or outsiders: ${names(uncert.map((r) => r.name))}.` : "", overdue.length ? `Recertification overdue: ${names(overdue.map((r) => r.name))}.` : ""].filter(Boolean).join(" ") });
  else if (reps.length) rows.push({ area: "Report certification", light: "green", what: "Every report for the board, a regulator or outsiders is certified and in date." });
  const outside = personalDataSystemsWithoutRecord(m);
  const incomplete = processingActivities(m).filter((a) => recordGaps(a).length > 0);
  const dpia = processingActivities(m).filter((a) => a.dpia === "needed");
  const holdsPersonal = (m.systems ?? []).some((s) => s.personalData) || processingActivities(m).length > 0;
  if (!holdsPersonal) rows.push({ area: "Personal data (GDPR)", light: "none", what: "No system is marked as holding personal data yet. Mark the ones that do in the catalogue." });
  else rows.push(outside.length || dpia.length
    ? { area: "Personal data (GDPR)", light: "red", what: [outside.length ? `Personal data with no Article 30 record: ${names(outside.map((s) => s.name))}.` : "", dpia.length ? `DPIA needed, not done: ${names(dpia.map((a) => a.name))}.` : ""].filter(Boolean).join(" ") }
    : incomplete.length
      ? { area: "Personal data (GDPR)", light: "amber", what: `Article 30 records to complete: ${names(incomplete.map((a) => a.name))}.` }
      : { area: "Personal data (GDPR)", light: "green", what: "Every system with personal data is in a complete Article 30 record." });
  const ai = aiRuleGaps(m, now).filter((g) => g.severity === "high" || g.severity === "critical");
  if (!(m.aiRules ?? []).length) rows.push({ area: "AI use (EU AI Act, GDPR)", light: "none", what: "No AI data rules yet. Add one for each source that AI tools may use." });
  else rows.push(ai.length
    ? { area: "AI use (EU AI Act, GDPR)", light: "red", what: `${ai.length} serious gap${ai.length === 1 ? "" : "s"}: ${names([...new Set(ai.map((g) => `${g.source}: ${g.title.charAt(0).toLowerCase()}${g.title.slice(1)}`))], 2)}.` }
    : { area: "AI use (EU AI Act, GDPR)", light: "green", what: "No serious gap in the AI data rules." });
  const nis2 = (m.systems ?? []).filter((s) => nis2Concerns(s, now).length > 0);
  const nis2Open = (m.systems ?? []).filter((s) => (s.nis2Status ?? "not-assessed") === "not-assessed");
  if (!(m.systems ?? []).length) rows.push({ area: "Resilience (NIS2)", light: "none", what: "No systems in the catalogue yet, so recovery cannot be checked." });
  else rows.push(nis2.length
    ? { area: "Resilience (NIS2)", light: "red", what: `Possibly in NIS2 scope with a gap: ${names(nis2.map((s) => `${s.name} (${nis2Concerns(s, now).join(", ")})`))}.${nis2Open.length ? ` ${nis2Open.length} system${nis2Open.length === 1 ? "" : "s"} not assessed.` : ""}` }
    : nis2Open.length
      ? { area: "Resilience (NIS2)", light: "amber", what: `${nis2Open.length} system${nis2Open.length === 1 ? "" : "s"} not yet assessed for NIS2.` }
      : { area: "Resilience (NIS2)", light: "green", what: "Every system possibly in NIS2 scope has an owner and a recovery test in the last 12 months." });
  const ret = retentionRules(m).filter((r) => disposalOverdue(r, now));
  if (!retentionRules(m).length) rows.push({ area: "Retention", light: "none", what: "No retention rules yet. Add one for each class of records, starting with personal data." });
  else rows.push(ret.length
    ? { area: "Retention", light: "amber", what: `No evidenced disposal or archive run: ${names(ret.map((r) => r.recordClass))}.` }
    : { area: "Retention", light: "green", what: "Every retention rule has an evidenced disposal or archive run, or is on legal hold." });
  return rows;
}

/** The vacant seats and unowned items, by name and what they leave uncovered, for the body of the pack. */
export function uncoveredSummary(m: ModelState, tv: TeamView): { who: string; what: string }[] {
  const out: { who: string; what: string }[] = [];
  for (const row of tv.rows) {
    const role = m.roles.find((x) => x.id === row.roleId);
    if (!role || role.holder) continue;
    out.push({ who: `${role.name} (vacant)`, what: tv.kinds.filter((k) => (row.counts[k] ?? 0) > 0).map((k) => pluralKind(k, row.counts[k]!)).join(", ") });
  }
  const byKind = new Map<string, string[]>();
  for (const u of tv.unowned) byKind.set(u.kind, [...(byKind.get(u.kind) ?? []), u.label]);
  for (const [kind, labels] of [...byKind].sort((a, b) => b[1].length - a[1].length))
    out.push({ who: `No owner: ${pluralKind(kind, labels.length)}`, what: labels.length > 3 ? `${labels.slice(0, 3).join(", ")} and ${labels.length - 3} more` : labels.join(", ") });
  return out;
}
