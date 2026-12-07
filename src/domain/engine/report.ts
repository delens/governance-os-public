/**
 * Steering committee report: one deterministic summary of the model for a governance council or executive sponsor.
 * Built only from the model; no AI, no external services. The page prints it (browser "Save as PDF").
 */
import type { ModelState, Severity } from "../types";
import { AI_ACT_RISKS } from "../types";
import { missionCoverage, buildRoadmap } from "./knowledge";
import { overallMaturity, assessedMissionIds } from "./maturity";
import { maturityLevel } from "../practice";
import { findWeaknesses, healthScore } from "./validation";
import { pctOwned } from "./metrics";
import { companyLabel, getRole, isVacant, needsPerson, officeLabel } from "./helpers";
import { itemOwnerRoleId, reviewCounts, reviewerOptions, reviewQueue } from "./delivery";
import { missionForArea } from "../missions";
import { horizonLabel, ninetyDayPlan, planAction, planReason } from "./ninety-day-plan";
import { daysSinceReview, reviewOverdue, toolNamesFor } from "./ai-rules";
import { registerSummary, type RegisterSummaryRow } from "./register-gaps";
import { nis2Overview, type Nis2Overview } from "./nis2";
import { recallDrills } from "./traceability";
import { ownerOfFinding, ownerParam } from "./owner-focus";
import type { Weakness } from "../types";
import { sinceLastPeriod, type SincePeriod } from "./periods";
import { dqExposure, hasCostEstimates, type Exposure } from "./cost";
import { bandStatus, bandSummary, businessRules, effectivePassRate, linkBands, rollup, technicalRules } from "./dq";

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low"];

export interface ReportData {
  company: string;
  office: string;
  kind: "demo" | "own";
  date: string;
  modelVersion: number;
  summary: { maturity: number; maturityName: string; missionsAssessed: number; health: number; coverage: number; owned: number; openIssues: number; criticalIssues: number; awaitingReview: number; reviewedItems: number };
  missions: { name: string; coverage: number; status: string; maturity: number; assessed: boolean; target: number }[];
  gaps: { severity: Severity; title: string; fix: string }[];
  people: { roles: number; named: number; vacant: { role: string; area: string }[]; unnamed: number; cdesWithoutOwner: string[] };
  issues: { title: string; severity: Severity; stage: string; owner: string; due: string }[];
  /** Business rule results against their target / acceptable / minimum levels, per CDE; amber and red first. */
  dq: { green: number; amber: number; red: number; onTarget: number; total: number; business: number; technical: number; measured: number; belowAcceptable: { rule: string; cde: string; result: number; acceptable: number; minimum: number; status: "amber" | "red"; owner: string }[] };
  /** Master data, code lists, processing records, retention, certified reports and data contracts. */
  registers: RegisterSummaryRow[];
  /** The NIS2 light and counts, from the same function the pack uses. */
  nis2: Nis2Overview;
  /** Open findings per owner (worst first), each linking to Review filtered to that owner. */
  findingsByOwner: { param: string; owner: string; total: number; critical: number; high: number }[];
  /** Findings that point at no single owner (model-wide gaps). */
  findingsUnattributed: number;
  /** The categories those model-wide findings fall in, largest first (at most three). */
  findingsUnattributedTop: { category: string; n: number }[];
  /** The last three recorded recall drills, newest first. */
  recallDrills: { date: string; label: string; detail: string }[];
  /** What moved since the last period close; undefined until a period has been closed. */
  sincePeriod: SincePeriod | undefined;
  /** Estimated monthly cost of poor data quality; undefined when nothing carries an estimate. */
  exposure: Exposure | undefined;
  aiRules: { source: string; permission: string; risk: string; logged: boolean; tools: string; owner: string; review: string }[];
  decisions: { what: string; who: string }[];
  next90: { when: string; title: string; why: string }[];
  /** At most NEXT90_PER_PERIOD items per period, in plan order: what the committee sees by default. */
  next90Preview: { when: string; title: string; why: string }[];
}

export function buildReport(m: ModelState, now = Date.now()): ReportData {
  const ws = findWeaknesses(m, now);
  const cov = missionCoverage(m);
  const maturity = overallMaturity(m);
  const avgCov = cov.length ? Math.round(cov.reduce((a, b) => a + b.coverage, 0) / cov.length) : 0;
  const open = m.dqIssues.filter((i) => i.stage !== "Closed");
  const roleName = (id: string | null | undefined) => {
    const r = getRole(m, id);
    if (!r) return "No owner";
    return r.holder ? `${r.holder} (${r.name})` : `${r.name}, vacant`;
  };
  const counts = reviewCounts(m);

  const gaps = [...ws].sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity)).slice(0, 8)
    .map((w) => ({ severity: w.severity, title: w.title, fix: w.fix }));

  const vacant = m.roles.filter((r) => isVacant(r)).map((r) => ({ role: r.name, area: r.domain ?? "" }));
  const unnamed = m.roles.filter((r) => needsPerson(r) && !isVacant(r)).length;
  const cdesWithoutOwner = m.cdes.filter((c) => !c.ownerRoleId || isVacant(getRole(m, c.ownerRoleId))).map((c) => c.name);

  const issues = [...open].sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity) || a.slaDue.localeCompare(b.slaDue)).slice(0, 10)
    .map((i) => ({ title: i.title, severity: i.severity, stage: i.stage, owner: roleName(i.ownerRoleId), due: i.slaDue.slice(0, 10) }));

  const aiRules = (m.aiRules ?? []).map((r) => {
    const days = daysSinceReview(r, now);
    return {
      source: r.source || "Unnamed source",
      permission: r.permission ?? "No decision yet",
      risk: AI_ACT_RISKS.find((x) => x.id === r.aiActRisk)?.label ?? "Not assessed",
      logged: r.logged,
      tools: toolNamesFor(m, r) || "—",
      owner: roleName(r.ownerRoleId),
      review: days === null ? "Never reviewed" : reviewOverdue(r, now) ? `Overdue (${days} days)` : `${days} days ago`,
    };
  });

  const decisions: { what: string; who: string }[] = [];
  for (const q of reviewQueue(m)) {
    const ownerId = itemOwnerRoleId(q.id);
    const mission = missionForArea(q.areaId)?.name;
    const by = ownerId ? `${roleName(ownerId)} marked it done` : "It was marked done";
    const reviewer = reviewerOptions(m, q.id)[0];
    decisions.push({
      what: `Sign off “${q.name}”${mission ? ` (${mission})` : ""}: ${by} with evidence; approve it or send it back`,
      who: reviewer ? `Any named person other than the owner, for example ${roleName(reviewer.id)}` : "Nobody yet: name a second person so someone other than the owner can sign off",
    });
  }
  for (const d of m.decisionRights) if (isVacant(getRole(m, d.ownerRoleId))) decisions.push({ what: `Name an owner for the decision “${d.decision}”`, who: roleName(d.escalationRoleId) });
  for (const r of m.aiRules ?? []) {
    if (!r.permission) decisions.push({ what: `Decide whether AI tools may use “${r.source}”`, who: roleName(r.ownerRoleId) });
    else if (!r.aiActRisk) decisions.push({ what: `Assess the EU AI Act risk band for “${r.source}”`, who: roleName(r.ownerRoleId) });
  }
  for (const e of m.ethicsReviews ?? []) if (e.status === "Draft" || e.status === "In review") decisions.push({ what: `Conclude the ethics review “${e.title}”`, who: roleName(e.ownerRoleId) });

  let next90 = ninetyDayPlan(m).map((p) => ({ when: horizonLabel(p.horizon), title: planAction(p.item), why: `${planReason(p.item)} (${p.item.mission})` }));
  if (!next90.length) next90 = buildRoadmap(m).filter((i) => i.phase.startsWith("Phase 1")).slice(0, 8).map((i) => ({ when: "Next 90 days", title: i.title, why: i.why }));

  const dqBands = bandSummary(m);
  const belowAcceptable: ReportData["dq"]["belowAcceptable"] = [];
  for (const r of businessRules(m)) {
    const p = effectivePassRate(m, r);
    for (const l of r.links) {
      const cde = m.cdes.find((c) => c.id === l.cdeId);
      if (!cde) continue;
      const b = linkBands(r, l);
      const st = bandStatus(p, b);
      if (st !== "green") belowAcceptable.push({ rule: r.name, cde: cde.name, result: p, acceptable: b.acceptable, minimum: b.minimum, status: st, owner: roleName(r.ownerRoleId) });
    }
  }
  belowAcceptable.sort((a, b) => (a.status === b.status ? a.result - b.result : a.status === "red" ? -1 : 1));
  const dq = { ...dqBands, business: businessRules(m).length, technical: technicalRules(m).length, measured: businessRules(m).filter((r) => rollup(m, r).rolledUp).length, belowAcceptable: belowAcceptable.slice(0, 8) };

  return {
    company: companyLabel(m),
    office: officeLabel(m),
    kind: m.kind === "own" ? "own" : "demo",
    date: new Date(now).toISOString().slice(0, 10),
    modelVersion: m.version,
    summary: { maturity, maturityName: maturityLevel(maturity).name, missionsAssessed: assessedMissionIds(m).length, health: healthScore(ws), coverage: avgCov, owned: pctOwned(m), openIssues: open.length, criticalIssues: open.filter((i) => i.severity === "critical").length, awaitingReview: counts.awaiting, reviewedItems: Object.values(m.delivery ?? {}).filter((d) => d?.review?.state === "approved").length },
    missions: cov.map((s) => ({ name: s.mission.name, coverage: s.coverage, status: s.status, maturity: s.maturity, assessed: s.assessed, target: s.target })),
    gaps,
    people: { roles: m.roles.length, named: m.roles.filter((r) => r.holder).length, vacant, unnamed, cdesWithoutOwner },
    issues,
    dq,
    registers: registerSummary(m, now),
    nis2: nis2Overview(m, now),
    ...findingsByOwnerOf(m, ws),
    recallDrills: recallDrills(m).slice(0, 3).map((d) => ({ date: d.at.slice(0, 10), label: d.label, detail: d.detail ?? "" })),
    sincePeriod: sinceLastPeriod(m),
    exposure: hasCostEstimates(m) ? dqExposure(m) : undefined,
    aiRules,
    decisions: decisions.slice(0, 12),
    next90,
    next90Preview: previewByPeriod(next90, NEXT90_PER_PERIOD),
  };
}

export const NEXT90_PER_PERIOD = 2;

/** Group findings by the owner they point at (same attribution as the owner panel and the Review filter). */
export function findingsByOwnerOf(m: ModelState, ws: Weakness[]): Pick<ReportData, "findingsByOwner" | "findingsUnattributed" | "findingsUnattributedTop"> {
  const groups = new Map<string | null, Weakness[]>();
  let unattributed = 0;
  const cats = new Map<string, number>();
  for (const w of ws) {
    const o = ownerOfFinding(m, w);
    if (o === undefined) { unattributed++; cats.set(w.category, (cats.get(w.category) ?? 0) + 1); continue; }
    groups.set(o, [...(groups.get(o) ?? []), w]);
  }
  const rows = [...groups.entries()].map(([o, list]) => ({
    param: ownerParam(o),
    owner: o === null ? "No owner" : m.roles.find((r) => r.id === o)?.name ?? o,
    total: list.length,
    critical: list.filter((w) => w.severity === "critical").length,
    high: list.filter((w) => w.severity === "high").length,
  }));
  rows.sort((a, b) => b.critical - a.critical || b.high - a.high || b.total - a.total || a.owner.localeCompare(b.owner));
  const top = [...cats.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([category, n]) => ({ category, n }));
  return { findingsByOwner: rows, findingsUnattributed: unattributed, findingsUnattributedTop: top };
}

/** Keep the first `perPeriod` items of each period ("First 30 days", …), preserving order. */
export function previewByPeriod<T extends { when: string }>(items: T[], perPeriod: number): T[] {
  const seen = new Map<string, number>();
  return items.filter((x) => {
    const n = seen.get(x.when) ?? 0;
    seen.set(x.when, n + 1);
    return n < perPeriod;
  });
}

/** "28 more findings concern the model as a whole rather than one owner. Largest groups: AI data rules (6), RACI (3) and Certified reports (2)." ("mostly" only when those groups are more than half.) */
export function unattributedLine(n: number, top: { category: string; n: number }[]): string {
  if (!n) return "";
  const head = `${n} more finding${n > 1 ? "s concern" : " concerns"} the model as a whole rather than one owner`;
  if (!top.length) return `${head}.`;
  const parts = top.map((t) => `${t.category} (${t.n})`);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const covered = top.reduce((a, t) => a + t.n, 0);
  return covered * 2 > n ? `${head}, mostly ${list}.` : `${head}. Largest groups: ${list}.`;
}
