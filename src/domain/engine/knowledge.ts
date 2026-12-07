import type { ArtefactStatus, DataFlow, GlossaryTerm, ModelState, Severity, TermStatus, Weakness } from "../types";
import { KNOWLEDGE_AREAS, type KnowledgeArea } from "../knowledge";
import { MISSIONS, areasForMission, type Mission } from "../missions";
import { dayPassed } from "./day";
import { incidentOverdue, nis2Incidents } from "./nis2";
import { gapList, questionsInPlay } from "./maturity";
import { getRole, isVacant, companyLabel } from "./helpers";
import { activityPct } from "./practice";
import { effectiveArtefact, artefactApprovedWithoutEvidence, isAwaitingReview } from "./delivery";

const DAY = 86_400_000;

/* ---------- Mission coverage (rolled up from the internal catalogue) ---------- */

export interface AreaScore {
  area: KnowledgeArea;
  /** Average maturity of the assessment domains of the area (0-5). */
  maturity: number;
  /** True when at least one situation of the area has been answered; otherwise `maturity` is only the default level 1. */
  assessed: boolean;
  target: number;
  /** Artefact completion, 0-100 (Approved = 1, Draft = 0.5). */
  artefactPct: number;
  /** Activity checklist completion, 0-100 (Done = 1, In progress = 0.5). */
  activityPct: number;
  /** Combined coverage 0-100: 50% maturity vs 5, 30% artefacts, 20% activities. */
  coverage: number;
  /** Activities whose Accountable role is missing or vacant. */
  vacantAccountable: string[];
  status: "Strong" | "Developing" | "Weak";
}

const ART_WEIGHT: Record<ArtefactStatus, number> = { Approved: 1, Draft: 0.5, Missing: 0 };

export function areaScores(m: ModelState): AreaScore[] {
  const qs = questionsInPlay(m);
  return KNOWLEDGE_AREAS.map((area) => {
    const own = qs.filter((q) => q.missionId === area.missionId);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const maturity = Math.round(avg(own.map((q) => m.answers[q.id] ?? 1)) * 10) / 10;
    const assessed = own.some((q) => m.answers[q.id] != null);
    const target = m.targets[area.missionId] ?? 4;
    const artefactPct = Math.round(avg(area.artefacts.map((a) => ART_WEIGHT[effectiveArtefact(m, a.id)])) * 100);
    const actPct = activityPct(m, area.id);
    // An unanswered area adds nothing for maturity: the default level 1 is a placeholder, not something done.
    const coverage = Math.round(((assessed ? maturity : 0) / 5) * 50 + artefactPct * 0.3 + actPct * 0.2);
    const vacantAccountable = area.activities.filter((a) => isVacant(getRole(m, a.A))).map((a) => a.name);
    const status = coverage >= 70 ? "Strong" : coverage >= 50 ? "Developing" : "Weak";
    return { area, maturity, assessed, target, artefactPct, activityPct: actPct, coverage, vacantAccountable, status };
  });
}

export const areaForDomain = (domain: string) => KNOWLEDGE_AREAS.find((a) => a.domains.includes(domain));

export interface MissionScore {
  mission: Mission;
  maturity: number;
  /** False until a situation of this mission is answered: the practice level is then "Not started", not level 1. */
  assessed: boolean;
  target: number;
  artefactPct: number;
  activityPct: number;
  coverage: number;
  vacantAccountable: string[];
  status: "Strong" | "Developing" | "Weak";
}

/** Rolls internal catalogue scores up to the six outcome missions. */
export function missionCoverage(m: ModelState): MissionScore[] {
  const parts = areaScores(m);
  return MISSIONS.map((mission) => {
    const own = parts.filter((s) => s.area.missionId === mission.id);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const maturity = Math.round(avg(own.map((s) => s.maturity)) * 10) / 10;
    const assessed = own.some((s) => s.assessed);
    const target = Math.round(avg(own.map((s) => s.target)) * 10) / 10;
    const artefactPct = Math.round(avg(own.map((s) => s.artefactPct)));
    const actPct = Math.round(avg(own.map((s) => s.activityPct)));
    // An unanswered area adds nothing for maturity: the default level 1 is a placeholder, not something done.
    const coverage = Math.round(((assessed ? maturity : 0) / 5) * 50 + artefactPct * 0.3 + actPct * 0.2);
    const vacantAccountable = [...new Set(own.flatMap((s) => s.vacantAccountable))];
    const status = coverage >= 70 ? "Strong" as const : coverage >= 50 ? "Developing" as const : "Weak" as const;
    return { mission, maturity, assessed, target, artefactPct, activityPct: actPct, coverage, vacantAccountable, status };
  });
}

/* ---------- Roadmap generator ---------- */

export type Phase = "Phase 1 · 0–3 months" | "Phase 2 · 3–6 months" | "Phase 3 · 6–12 months";
export const PHASES: Phase[] = ["Phase 1 · 0–3 months", "Phase 2 · 3–6 months", "Phase 3 · 6–12 months"];

export interface RoadmapItem {
  id: string;
  phase: Phase;
  area: string;
  title: string;
  why: string;
  ownerRoleId: string;
  effort: "S" | "M" | "L";
  kind: "maturity" | "artefact" | "accountability";
}

/** Lower-cases the first letter of a name unless it starts an acronym ("DQ scorecard" stays as written). */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);

/** How many items each phase can hold: about what one data office can carry at once. Later items move to the next phase. */
export const PHASE_CAPACITY = [10, 14] as const;

/**
 * Builds a phased roadmap from maturity gaps, missing artefacts and vacant accountable roles. Pure.
 * Items are ranked (vacant accountable roles, serious practice gaps, outputs that only need a review or sign-off,
 * then outputs to create, weakest missions first) and poured into the phases up to each phase's capacity, so signing
 * off an existing draft never waits a year and the first quarter is not overloaded. Drafts are signed off per mission.
 */
export function buildRoadmap(m: ModelState): RoadmapItem[] {
  const ranked: { item: Omit<RoadmapItem, "phase">; tier: number }[] = [];
  const gapTier = (s: Severity) => (s === "critical" || s === "high" ? 1 : s === "medium" ? 6 : 8);
  for (const sc of missionCoverage(m)) {
    const areas = areasForMission(sc.mission.id);
    const owner = areas[0]?.activities[0]?.A ?? "r-hodg";
    const weak = sc.status === "Weak";
    for (const name of sc.vacantAccountable)
      ranked.push({ tier: 0, item: { id: `acc-${sc.mission.id}-${ranked.length}`, area: sc.mission.name, title: `Staff the accountable role for "${name}"`, why: "The accountable role is vacant, so decisions in this mission have no owner.", ownerRoleId: "r-hodg", effort: "S", kind: "accountability" } });
    const drafts: string[] = [];
    for (const art of areas.flatMap((a) => a.artefacts)) {
      const st = effectiveArtefact(m, art.id);
      if (st === "Approved") continue;
      const evidence = artefactApprovedWithoutEvidence(m, art.id);
      const review = !evidence && isAwaitingReview(m, art.id);
      // Drafts that only need sign-off are approved together, one item per mission.
      if (st !== "Missing" && !evidence && !review) { drafts.push(lowerFirst(art.name)); continue; }
      const verb = st === "Missing" ? "Create" : evidence ? "Add evidence for" : "Review";
      const tier = st === "Missing" ? (weak ? 3 : 7) : 2;
      ranked.push({ tier, item: { id: `art-${art.id}`, area: sc.mission.name, title: `${verb} the ${lowerFirst(art.name)}`, why: art.purpose, ownerRoleId: owner, effort: st === "Missing" ? "M" : "S", kind: "artefact" } });
    }
    if (drafts.length === 1) ranked.push({ tier: 2, item: { id: `appr-${sc.mission.id}`, area: sc.mission.name, title: `Approve the ${drafts[0]}`, why: "The draft exists; it needs a named approver and linked evidence.", ownerRoleId: owner, effort: "S", kind: "artefact" } });
    else if (drafts.length > 1) ranked.push({ tier: 2, item: { id: `appr-${sc.mission.id}`, area: sc.mission.name, title: `Approve ${drafts.length} drafted outputs`, why: `Drafts exist for the ${drafts.slice(0, -1).join(", ")} and ${drafts[drafts.length - 1]}; each needs a named approver and linked evidence.`, ownerRoleId: owner, effort: drafts.length > 3 ? "M" : "S", kind: "artefact" } });
  }
  for (const g of gapList(m)) {
    const areas = areasForMission(g.missionId);
    ranked.push({ tier: gapTier(g.severity), item: { id: `gap-${g.missionId}`, area: g.domain, title: `${g.domain}: lift practice from ${g.current} to ${g.target}`, why: g.action, ownerRoleId: areas[0]?.activities[0]?.A ?? "r-hodg", effort: g.gap >= 1.5 ? "L" : "M", kind: "maturity" } });
  }
  ranked.sort((a, b) => a.tier - b.tier || a.item.area.localeCompare(b.item.area));
  // Each phase holds at most its capacity, and the first two together never take more than three quarters of the plan.
  const p1 = Math.min(PHASE_CAPACITY[0], Math.ceil(ranked.length * 0.4));
  const p2 = Math.min(PHASE_CAPACITY[1], Math.ceil(ranked.length * 0.35));
  const out = ranked.map((r, i): RoadmapItem => ({ ...r.item, phase: i < p1 ? PHASES[0]! : i < p1 + p2 ? PHASES[1]! : PHASES[2]! }));
  return out.sort((a, b) => PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase) || a.area.localeCompare(b.area));
}

/* ---------- Policy & standards library ---------- */

export function policyMarkdown(m: ModelState, area: KnowledgeArea): string {
  const role = (id: string) => getRole(m, id)?.name ?? id;
  const arts = area.artefacts.map((a) => `- **${a.name}** (${artefactApprovedWithoutEvidence(m, a.id) ? "Approved, evidence missing" : isAwaitingReview(m, a.id) ? "Awaiting review" : m.artefacts[a.id] ?? "Missing"}): ${a.purpose}`);
  return [
    `### ${area.policy.title}`,
    `**Purpose.** ${area.goal}`,
    `**Scope.** All ${companyLabel(m)} legal entities, business units and systems that create, hold or use the data this policy covers.`,
    "**Policy statements.**", ...area.policy.statements.map((s, i) => `${i + 1}. ${s}`),
    "**Roles.**", ...area.activities.map((a) => `- ${a.name}: accountable ${role(a.A)}; responsible ${a.R.map(role).join(", ")}`),
    "**Supporting standards and artefacts.**", ...arts,
    "**Measures.**", ...area.measures.map((x) => `- ${x}`),
    "**Compliance and exceptions.** Deviations require a time-bound exception under the policy-exception decision right. The policy owner reviews this document at least annually.",
  ].join("\n\n");
}

export function policyLibraryMarkdown(m: ModelState, areaIds?: string[]): string {
  const areas = KNOWLEDGE_AREAS.filter((a) => !areaIds || areaIds.includes(a.id) || areaIds.includes(a.missionId));
  return [`# ${companyLabel(m)} · Data Policy & Standards Library`, `_Generated from model v${m.version}_`, ...areas.map((a) => policyMarkdown(m, a))].join("\n\n");
}

/* ---------- Glossary ---------- */

export const nextTermStatus = (s: TermStatus): TermStatus | null => (s === "Draft" ? "In review" : s === "In review" ? "Approved" : null);

/** Why a term cannot move forward yet (approval needs an owner, a steward and a definition). */
export function termBlockers(t: GlossaryTerm): string[] {
  const b: string[] = [];
  if (t.status === "In review") {
    if (!t.ownerRoleId) b.push("Needs an owner before approval");
    if (!t.stewardRoleId) b.push("Needs a steward before approval");
    if (t.definition.trim().length < 20) b.push("Definition too short");
  }
  return b;
}

export const termOverdue = (t: GlossaryTerm, now = Date.now()) => t.status === "Approved" && dayPassed(t.reviewDue, now);

export function glossaryStats(m: ModelState, now = Date.now()) {
  const by = (s: TermStatus) => m.terms.filter((t) => t.status === s).length;
  const approvedCdes = new Set(m.terms.filter((t) => t.status === "Approved").flatMap((t) => t.cdeIds));
  return {
    total: m.terms.length, draft: by("Draft"), review: by("In review"), approved: by("Approved"), deprecated: by("Deprecated"),
    overdue: m.terms.filter((t) => termOverdue(t, now)).length,
    cdeLinkedPct: m.cdes.length ? Math.round((m.cdes.filter((c) => approvedCdes.has(c.id)).length / m.cdes.length) * 100) : 0,
  };
}

/* ---------- Lineage ---------- */

/** Flows that carry a CDE, upstream to downstream. */
export const flowsForCde = (m: ModelState, cdeId: string): DataFlow[] => m.flows.filter((f) => f.cdeIds.includes(cdeId));

/** Systems on the lineage path of a CDE. */
export function lineagePath(m: ModelState, cdeId: string): Set<string> {
  const s = new Set<string>();
  for (const f of flowsForCde(m, cdeId)) { s.add(f.from); s.add(f.to); }
  return s;
}

const sysName = (m: ModelState, id: string) => m.systems.find((s) => s.id === id)?.name ?? id;

/* ---------- Catalogue, lineage and operations checks ---------- */

export function catalogWeaknesses(m: ModelState, now = Date.now()): Omit<Weakness, "id">[] {
  const out: Omit<Weakness, "id">[] = [];
  const terms = m.terms ?? [];
  for (const t of terms) {
    if (t.status === "Approved" && !t.ownerRoleId)
      out.push({ category: "Metadata", severity: "high", title: `Approved term "${t.name}" has no owner`, evidence: "The definition was approved but nobody is accountable for it.", impact: "Definitions drift without an owner; reports interpret the same term differently.", fix: "Assign an owner role to the term.", link: { to: "/catalog", tab: "glossary" } });
    if (termOverdue(t, now))
      out.push({ category: "Metadata", severity: "low", title: `Glossary term "${t.name}" is past its review date`, evidence: `Review was due ${t.reviewDue}.`, impact: "Stale definitions undermine trust in the glossary.", fix: "Have the owner re-confirm or update the definition.", link: { to: "/catalog", tab: "glossary" } });
    if (t.status === "Deprecated" && t.cdeIds.length)
      out.push({ category: "Metadata", severity: "medium", title: `Deprecated term "${t.name}" is still linked to CDEs`, evidence: `${t.cdeIds.length} ${t.cdeIds.length === 1 ? "CDE still points" : "CDEs still point"} to a retired definition.`, impact: "Reports may be built on a definition the business has withdrawn.", fix: "Relink the CDEs to the replacement term.", link: { to: "/catalog", tab: "glossary" } });
  }
  for (const f of m.flows ?? []) {
    if (f.mode === "Manual" && !f.controlled && f.cdeIds.length)
      out.push({ category: "Lineage", severity: "high", title: `Manual, uncontrolled flow ${sysName(m, f.from)} → ${sysName(m, f.to)}`, evidence: `Carries ${f.cdeIds.length} ${f.cdeIds.length === 1 ? "CDE" : "CDEs"} with no reconciliation control.`, impact: "Errors introduced by hand reach reports undetected.", fix: "Add a reconciliation control and plan automation of the flow.", link: { to: "/catalog", tab: "lineage" } });
  }
  for (const s of m.systems ?? []) {
    // A system that may fall under NIS2 needs named custody and tested recovery whatever its classification (Art. 21(2)(c)).
    const nis2 = s.nis2Status === "may-be-in-scope";
    const why = nis2 ? " It may be in scope of NIS2, whose Article 21 asks for business continuity, backup management and disaster recovery." : "";
    if (!s.custodianRoleId)
      out.push({ category: "Storage & Operations", severity: nis2 ? "high" : "medium", title: `System "${s.name}" has no custodian`, evidence: `${s.layer} system (${s.tech}) without technical custody.${why}`, impact: "Nobody is responsible for availability, access and recovery of the data.", fix: "Assign a custodian role.", link: { to: "/catalog", tab: "systems" } });
    if (!s.recoveryTested && (nis2 || s.classification === "Restricted" || s.classification === "Confidential"))
      out.push({ category: "Storage & Operations", severity: nis2 ? "high" : "medium", title: `Recovery of "${s.name}" not tested`, evidence: `${nis2 ? "NIS2 in-scope candidate" : `${s.classification} data`} with no restore test in the last 12 months.${why}`, impact: nis2 ? "An outage could stop operations and breach NIS2 risk-management duties." : "An outage could cause permanent loss of sensitive data.", fix: "Schedule and evidence a restore test.", link: { to: "/catalog", tab: "systems" } });
  }
  for (const i of nis2Incidents(m)) {
    const late = incidentOverdue(i);
    if (late.length)
      out.push({ category: "Storage & Operations", severity: "high", title: `Significant incident "${i.title}" is past a NIS2 reporting deadline`, evidence: `Not yet sent: ${late.map((s) => `${s.label.toLowerCase()} (due within ${s.deadline})`).join(", ")}.`, impact: "NIS2 asks for an early warning within 24 hours, a notification within 72 hours and a final report within one month of detection; a missed deadline is a breach of the reporting duty.", fix: "Send the missing report to your national authority and record the date.", link: { to: "/registers", tab: "incidents" } });
  }
  return out;
}

export const daysUntil = (iso: string, now = Date.now()) => Math.round((Date.parse(iso) - now) / DAY);
