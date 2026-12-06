import type { AutoFix, ModelState, Severity, Weakness } from "../types";
import { checkRaciRow } from "./raci";
import { workflowWarnings } from "./workflow";
import { answeredMissionIds, gapList } from "./maturity";
import { catalogWeaknesses } from "./knowledge";
import { lifecycleWeaknesses, registerWeaknesses } from "./registers";
import { documentWeaknesses } from "./documents";
import { activityPct } from "./practice";
import { effectiveArtefact } from "./delivery";
import { getRole, isVacant, clamp, defaultRoleIds } from "./helpers";
import { aiRuleGaps, applyAiGap, type AiGapKind } from "./ai-rules";
import { biasScreen, BIAS_DISCLAIMER, cdesWithoutRule, ownershipFindings, ruleBreaches, ruleSplitFindings, RULE_SPLIT_TEXT, toleranceFindings } from "./dq";

export const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low"];
const WEIGHT: Record<Severity, number> = { critical: 12, high: 6, medium: 3, low: 1 };

/** A role with a person in it to suggest as owner: the default owner or escalation role first, then any filled role. */
const fallbackRole = (m: ModelState, exclude?: string) => {
  const d = defaultRoleIds(m);
  const preferred = [d.owner, d.escalation].map((id) => getRole(m, id)).find((r) => r && r.holder && r.id !== exclude);
  return preferred?.id ?? m.roles.find((r) => r.holder && r.id !== exclude)?.id;
};

const AI_IMPACT: Record<AiGapKind, string> = {
  owner: "Nobody can say yes or no when someone asks to use this data with AI.",
  decision: "People guess, and the data may end up in a tool nobody checked.",
  personal_allowed: "Information about people can leave the company inside prompts.",
  confidential_allowed: "Contracts, prices or designs can end up in public AI tools the company has no agreement with.",
  conditions: "People know there are limits, but not which uses are allowed or which fields to keep out.",
  tools: "People pick their own tools, including ones the company has not checked.",
  logging: "If something goes wrong, nobody can see what was shared.",
  tool_dpa: "The vendor has no written duty to protect this data, delete it or tell you about a breach.",
  deployer_duties: "A high-risk system runs without the safeguards the AI Act asks of the company using it.",
  tool_training: "What people type may end up in the vendor's next model.",
  review: "The rule may no longer match the tools or the data.",
  high_risk: "A high-risk use is missing logging or a named owner.",
  no_cdes: "Data owners cannot see that AI tools may use their sensitive data, so the rule is easy to miss when the data changes.",
};

/** Detects structural weaknesses in the model. Pure. */
export function findWeaknesses(m: ModelState, now = Date.now()): Weakness[] {
  const out: Weakness[] = [];
  const add = (w: Omit<Weakness, "id">) => out.push({ ...w, id: `w-${out.length}` });

  for (const p of m.processes) {
    const rc = checkRaciRow(m, p.id);
    const reg = p.regulatory ? "Unclear accountability on a compliance-critical process: decisions and sign-offs can be challenged." : "Unclear accountability: work is duplicated or dropped.";
    if (rc.issues.includes("Multiple A"))
      add({ category: "RACI", severity: "high", title: `Multiple Accountable roles on "${p.name}"`, evidence: `${rc.aRoles.length} roles marked A.`, impact: reg, fix: "Keep exactly one A.", link: { to: "/design", tab: "raci" }, autoFix: { kind: "setSingleA", processId: p.id, roleId: rc.aRoles[0]! } });
    if (rc.issues.includes("No A")) {
      const r = fallbackRole(m);
      add({ category: "RACI", severity: "critical", title: `No Accountable role on "${p.name}"`, evidence: "Nobody is marked A.", impact: reg, fix: "Assign one Accountable role.", link: { to: "/design", tab: "raci" }, ...(r ? { autoFix: { kind: "setSingleA", processId: p.id, roleId: r } as AutoFix } : {}) });
    }
    if (rc.issues.includes("No R")) add({ category: "RACI", severity: "high", title: `No Responsible role on "${p.name}"`, evidence: "Nobody is marked R.", impact: reg, fix: "Assign a Responsible role.", link: { to: "/design", tab: "raci" } });
    if (rc.issues.includes("R is vacant")) {
      const rid = rc.rRoles[0]!;
      const covered = rc.rRoles.some((id) => { const bk = getRole(m, id)?.backupRoleId; return !!bk && !isVacant(getRole(m, bk)); });
      if (covered) {
        add({ category: "RACI", severity: "medium", title: `Responsible role on "${p.name}" is vacant (covered by backup)`, evidence: `${getRole(m, rid)?.name} has no holder; a backup role acts.`, impact: reg, fix: "Recruit to the role; backups add delay.", link: { to: "/design", tab: "roles" } });
      } else {
        const b = fallbackRole(m, rid);
        add({ category: "RACI", severity: "critical", title: `Only Responsible role on "${p.name}" is vacant`, evidence: `${getRole(m, rid)?.name} has no holder and no backup.`, impact: reg, fix: "Fill the role or assign a backup.", link: { to: "/design", tab: "roles" }, ...(b ? { autoFix: { kind: "assignBackup", roleId: rid, backupRoleId: b } as AutoFix } : {}) });
      }
    }
  }

  const unnamedTemplates = m.roles.filter((r) => r.template && !r.holder);
  if (unnamedTemplates.length) {
    add({ category: "Roles", severity: "low", title: `${unnamedTemplates.length} starter role${unnamedTemplates.length === 1 ? "" : "s"} still need a person`, evidence: unnamedTemplates.slice(0, 6).map((r) => r.name).join(", ") + (unnamedTemplates.length > 6 ? ` and ${unnamedTemplates.length - 6} more` : "") + ".", impact: "Decisions can still be assigned to the role; a named person makes them easier to run.", fix: "Open a role and assign a person, or mark it vacant if the post is deliberately empty.", link: { to: "/design", tab: "roles" } });
  }

  for (const r of m.roles) {
    if (isVacant(r) && (!r.backupRoleId || isVacant(getRole(m, r.backupRoleId)))) {
      const b = fallbackRole(m, r.id);
      add({ category: "Vacancy", severity: "high", title: `${r.name} vacant with no backup`, evidence: "No holder and no filled backup role.", impact: "Single point of failure: work stops when one person is unavailable.", fix: "Recruit or assign a backup role.", link: { to: "/design", tab: "roles" }, ...(b ? { autoFix: { kind: "assignBackup", roleId: r.id, backupRoleId: b } as AutoFix } : {}) });
    }
  }

  for (const wf of m.workflows) {
    for (const w of workflowWarnings(m, wf)) {
      if (w.kind === "vacant_owner" || w.kind === "name_person") continue;
      const esc = fallbackRole(m);
      const fixable = (w.kind === "dead_end" || w.kind === "no_escalation") && w.stepId && esc;
      add({ category: "Workflow", severity: w.severity, title: `${wf.name}: ${w.message}`, evidence: w.message, impact: w.kind === "sla_window" || w.kind === "total_sla" ? "Deadlines are missed and stakeholders wait for data or decisions." : "Issues stall without anyone empowered to unblock them.", fix: w.kind.includes("sla") ? "Shorten SLAs or split the step." : "Add an escalation path.", link: { to: "/configure", tab: "workflows" }, ...(fixable ? { autoFix: { kind: "addEscalation", workflowId: wf.id, stepId: w.stepId!, roleId: esc! } as AutoFix } : {}) });
    }
  }

  for (const c of m.cdes) {
    const ownerRole = c.ownerRoleId ? getRole(m, c.ownerRoleId) : undefined;
    const ownerBackup = ownerRole?.backupRoleId ? getRole(m, ownerRole.backupRoleId) : undefined;
    if (ownerRole && isVacant(ownerRole) && ownerBackup && !isVacant(ownerBackup)) {
      add({ category: "CDE ownership", severity: "medium", title: `CDE "${c.name}" relies on an interim owner`, evidence: `${ownerRole.name} is vacant; ${ownerBackup.name} acts as backup.`, impact: "Decisions on the data element depend on a stand-in with limited mandate.", fix: "Recruit to the owner role.", link: { to: "/design", tab: "roles" } });
    } else if (!c.ownerRoleId || isVacant(ownerRole)) {
      const owner = m.roles.find((r) => r.bodyId === "b-owners" && r.domain === c.domain && r.holder)?.id ?? fallbackRole(m);
      add({ category: "CDE ownership", severity: c.regulatoryReports.length ? "critical" : "high", title: `CDE "${c.name}" has no accountable owner`, evidence: c.ownerRoleId ? "Owner role is vacant." : "No owner assigned.", impact: "Nobody can take or defend decisions on the data element; fixes and sign-offs stall.", fix: "Assign a named business data owner.", link: { to: "/design", tab: "model" }, ...(owner && !c.ownerRoleId ? { autoFix: { kind: "assignCdeOwner", cdeId: c.id, roleId: owner } as AutoFix } : {}) });
    }
    if (c.regulatoryReports.length && c.lineageCoverage < 60)
      add({ category: "Lineage", severity: "medium", title: `Low lineage on "${c.name}" (${c.lineageCoverage}%)`, evidence: `Feeds ${c.regulatoryReports.join(", ")}.`, impact: "Changes and errors cannot be traced to their source; impact analysis is slow.", fix: "Extend automated lineage.", link: { to: "/catalog", tab: "lineage" } });
  }

  for (const c of m.cdes) {
    if (!c.stewardRoleId || isVacant(getRole(m, c.stewardRoleId))) {
      const st = m.roles.find((r) => r.bodyId === "b-stewards" && r.domain === c.domain && r.holder)?.id;
      add({ category: "CDE stewardship", severity: c.regulatoryReports.length ? "high" : "medium", title: `CDE "${c.name}" has no data steward`, evidence: c.stewardRoleId ? "Steward role is vacant." : `No steward assigned${st ? "" : ` and no ${c.domain} steward role exists`}.`, impact: "No one runs day-to-day definition, quality and issue triage for the data element.", fix: st ? "Assign the domain data steward." : `Create and staff a ${c.domain} data steward role.`, link: { to: "/design", tab: "model" }, ...(st && !c.stewardRoleId ? { autoFix: { kind: "assignCdeSteward", cdeId: c.id, roleId: st } as AutoFix } : {}) });
    }
  }

  const noRule = cdesWithoutRule(m);
  if (noRule.length) {
    const reg = noRule.filter((c) => c.regulatoryReports.length);
    add({ category: "DQ rules", severity: reg.length ? "high" : "medium", title: `${noRule.length} of ${m.cdes.length} CDEs have no DQ rule`, evidence: noRule.slice(0, 6).map((c) => c.name).join(", ") + (noRule.length > 6 ? ` and ${noRule.length - 6} more` : ""), impact: "Quality of these data elements is not measured, so problems surface only downstream.", fix: "Link at least one business rule with agreed target, acceptable and minimum levels to every CDE.", link: { to: "/configure", tab: "rules" } });
  }
  for (const f of toleranceFindings(m)) {
    if (f.kind === "loosened")
      add({ category: "DQ rules", severity: "medium", title: `Minimum for "${f.rule.name}" loosened on ${f.cde.name}`, evidence: `${f.tolerance}% minimum on this CDE vs ${f.rule.threshold}% for the rule.`, impact: "Lower quality is accepted silently on this data element.", fix: "Restore the rule's minimum or record an approved exception.", link: { to: "/configure", tab: "rules" }, autoFix: { kind: "setTolerance", ruleId: f.rule.id, cdeId: f.cde.id, tolerance: f.rule.threshold } });
    else if (f.kind === "inverted")
      add({ category: "DQ rules", severity: "medium", title: `Levels out of order for "${f.rule.name}" on ${f.cde.name}`, evidence: `Minimum ${f.bands.minimum}%, acceptable ${f.bands.acceptable}%, target ${f.bands.target}% on this CDE.`, impact: "With the minimum above the acceptable level (or acceptable above target) a result can be red and green at once, so the status cannot be trusted.", fix: "Set the CDE levels so that minimum ≤ acceptable ≤ target, or remove the CDE-level override.", link: { to: "/configure", tab: "rules" } });
    else
      add({ category: "DQ rules", severity: "medium", title: `Inconsistent ${f.dimension.toLowerCase()} tolerances on ${f.cde.name}`, evidence: `Tolerances ${f.tolerances.join("% / ")}% across ${f.ruleIds.join(", ")}.`, impact: "The same data element is judged fit or unfit depending on which rule is read.", fix: "Agree one tolerance per dimension with the data owner.", link: { to: "/configure", tab: "rules" } });
  }
  for (const b of ruleBreaches(m)) {
    const tracked = m.dqIssues.find((i) => i.stage !== "Closed" && i.cdeId === b.cde.id);
    add({ category: "DQ rules", severity: tracked ? "medium" : b.cde.regulatoryReports.length ? "high" : "medium", title: `"${b.rule.name}" below minimum on ${b.cde.name}`, evidence: `Pass ${b.passRate}% vs ${b.tolerance}% minimum${tracked ? `; tracked in ${tracked.id}` : "; no open DQ issue"}.`, impact: "Data below the agreed minimum is reaching its consumers.", fix: tracked ? "Advance the tracked issue to closure." : "Log a DQ issue (remediation is prefilled from the rule).", link: { to: "/dq-issues" } });
  }

  const split = ruleSplitFindings(m);
  const SPLIT_FIX: Record<string, { sev: "high" | "medium" | "low"; impact: string; fix: string }> = {
    "no-owner": { sev: "medium", impact: "Nobody in the business agrees the levels or decides when the rule is met.", fix: "Name the business owner of the rule, usually the owner of its CDE." },
    "no-implements": { sev: "medium", impact: "The technical result does not count towards any business rule.", fix: "Pick the business rule this check implements." },
    "implements-missing": { sev: "medium", impact: "The technical result does not count towards any business rule.", fix: "Pick the business rule this check implements." },
    "implements-technical": { sev: "medium", impact: "Results roll up only into business rules.", fix: "Point the technical rule at a business rule." },
    "no-expression": { sev: "low", impact: "Nobody can rerun or audit the check.", fix: "Write the rule expression as it runs in the system." },
    "no-system": { sev: "low", impact: "It is not clear where the check runs.", fix: "Pick the system where the check runs." },
    "no-tech-owner": { sev: "low", impact: "Nobody fixes the check when it breaks.", fix: "Name the technical owner." },
    "has-links": { sev: "low", impact: "CDE results could be counted twice.", fix: "Remove the direct CDE links; the business rule carries them." },
    "bands-order": { sev: "medium", impact: "Green, amber and red cannot be read reliably.", fix: "Set minimum ≤ acceptable ≤ target." },
    "cde-bands-order": { sev: "medium", impact: "Green, amber and red cannot be read reliably on this CDE.", fix: "Set minimum ≤ acceptable ≤ target for the CDE." },
  };
  const byProblem = new Map<string, typeof split>();
  for (const f of split) byProblem.set(f.problem, [...(byProblem.get(f.problem) ?? []), f]);
  for (const [problem, list] of byProblem) {
    const meta = SPLIT_FIX[problem]!;
    const technicalSide = ["no-implements", "implements-missing", "implements-technical", "no-expression", "no-system", "no-tech-owner", "has-links"].includes(problem);
    add({ category: "DQ rules", severity: meta.sev, title: `${list.length} ${technicalSide ? "technical" : "business"} rule${list.length === 1 ? "" : "s"}: ${RULE_SPLIT_TEXT[problem as keyof typeof RULE_SPLIT_TEXT]}`, evidence: list.slice(0, 5).map((f) => f.rule.name).join(", ") + (list.length > 5 ? ` and ${list.length - 5} more` : "") + ".", impact: meta.impact, fix: meta.fix, link: { to: "/configure", tab: "rules" } });
  }

  for (const f of ownershipFindings(m))
    add({ category: "Ownership consistency", severity: f.severity, title: f.title, evidence: `${f.evidence} CDEs: ${f.cdeIds.map((id) => m.cdes.find((c) => c.id === id)?.name ?? id).join(", ")}.`, impact: "Accountability for business data sits with the wrong role or domain.", fix: "Align ownership and stewardship with the business domain.", link: { to: "/design", tab: "model" } });

  for (const ds of m.aiDatasets) {
    const b = biasScreen(ds);
    if (b.flagged)
      add({ category: "AI data", severity: "high", title: `Possible bias in "${ds.name}"`, evidence: `${b.note} ${BIAS_DISCLAIMER.split(".")[0]}.`, impact: "The AI system may produce unfair outcomes for some groups.", fix: "Examine the data and document mitigation measures before release.", link: { to: "/protect" } });
    if (!ds.documented)
      add({ category: "AI data", severity: "medium", title: `Dataset governance not documented: "${ds.name}"`, evidence: "Origin, preparation steps, assumptions and data gaps are not recorded.", impact: "Dataset fitness for purpose cannot be demonstrated or reviewed.", fix: "Complete the dataset documentation.", link: { to: "/protect" } });
  }

  for (const g of aiRuleGaps(m, now)) {
    const canFix = g.action.kind !== "edit";
    add({ category: "AI data rules", severity: g.severity, title: `${g.source}: ${g.title.charAt(0).toLowerCase() + g.title.slice(1)}`, evidence: g.title + ".", impact: AI_IMPACT[g.kind], fix: g.fix, link: { to: "/ai-rules" }, ...(canFix ? { autoFix: { kind: "fixAiRule", ruleId: g.ruleId, gapId: g.id } } : {}) });
  }

  for (const i of m.dqIssues) {
    if (i.stage !== "Closed" && new Date(i.slaDue).getTime() < now)
      add({ category: "DQ issues", severity: i.severity === "critical" ? "critical" : "high", title: `DQ issue ${i.id} breached SLA`, evidence: `${i.title} — due ${i.slaDue.slice(0, 10)}, stage ${i.stage}.`, impact: "Known data problems persist past the committed date.", fix: "Escalate and advance remediation.", link: { to: "/dq-issues" } });
  }

  // A mission with no answered situation is "not assessed yet", not a gap: unanswered situations default to level 1.
  const answeredMissions = new Set(answeredMissionIds(m));
  for (const g of gapList(m)) if (g.severity === "critical" && answeredMissions.has(g.missionId))
    add({ category: "Maturity", severity: "medium", title: `Maturity gap in ${g.domain} (${g.gap})`, evidence: `Current ${g.current} vs target ${g.target}.`, impact: "Operating model maturity below target.", fix: g.action, link: { to: "/assess" } });

  for (const w of catalogWeaknesses(m, now)) add(w);
  for (const w of registerWeaknesses(m, now)) add(w);
  for (const w of lifecycleWeaknesses(m, now)) add(w);
  for (const w of documentWeaknesses(m, now)) add(w);
  const ethicsApproved = (m.ethicsReviews ?? []).filter((r) => r.status === "Approved").length;
  if (m.aiDatasets.length > 0 && ethicsApproved === 0)
    add({ category: "Ethics", severity: "high", title: "AI datasets are in use without an approved ethics review", evidence: `${m.aiDatasets.length} AI dataset${m.aiDatasets.length > 1 ? "s" : ""} recorded; no review in the register is approved.`, impact: "Significant uses of data reach production without anyone having examined their effects.", fix: "Log a review for each significant AI use on the Responsible use page and take it to a decision.", link: { to: "/protect" } });
  if (effectiveArtefact(m, "eth-principles") !== "Approved")
    add({ category: "Ethics", severity: "medium", title: "Data handling principles are not yet approved", evidence: "The ethics policy artefact is still draft or missing, or has no linked evidence.", impact: "Significant data uses can go live without a shared view of what 'fair' means.", fix: "Approve the handling principles and apply them to new uses.", link: { to: "/protect" } });
  if ((m.commsPlan ?? []).length === 0)
    add({ category: "Change", severity: "medium", title: "No communication plan is in place", evidence: "The change programme has no planned audiences or messages.", impact: "The operating model stays on paper; people keep working the old way.", fix: "Add audiences, messages and owners on the Adoption page.", link: { to: "/change" } });
  if (activityPct(m, "ethics") < 30)
    add({ category: "Ethics", severity: "low", title: "Ethics practice activities have barely started", evidence: "Fewer than 30% of the ethics activity checklist is complete.", impact: "Risk reviews will be improvised when a sensitive use appears.", fix: "Work through the ethics practices, starting with principles and the risk model.", link: { to: "/missions" } });
  return out.sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity));
}

export function healthScore(ws: Weakness[]): number {
  return Math.round(clamp(100 - ws.reduce((a, w) => a + WEIGHT[w.severity], 0) / 4));
}

/** Returns a new model with the fix applied. */
export function applyAutoFix(m: ModelState, f: AutoFix): ModelState {
  const n: ModelState = structuredClone(m);
  switch (f.kind) {
    case "setSingleA": {
      const row = { ...(n.raci[f.processId] ?? {}) };
      for (const k of Object.keys(row)) if (row[k] === "A") row[k] = k === f.roleId ? "A" : "R";
      row[f.roleId] = "A";
      n.raci[f.processId] = row;
      break;
    }
    case "assignBackup": n.roles = n.roles.map((r) => (r.id === f.roleId ? { ...r, backupRoleId: f.backupRoleId } : r)); break;
    case "addEscalation":
      n.workflows = n.workflows.map((w) => w.id !== f.workflowId ? w : { ...w, steps: w.steps.map((s) => (s.id === f.stepId ? { ...s, escalationRoleId: f.roleId, escalateAfterHours: s.escalateAfterHours ?? s.slaHours } : s)) });
      break;
    case "assignCdeOwner": n.cdes = n.cdes.map((c) => (c.id === f.cdeId ? { ...c, ownerRoleId: f.roleId } : c)); break;
    case "assignCdeSteward": n.cdes = n.cdes.map((c) => (c.id === f.cdeId ? { ...c, stewardRoleId: f.roleId } : c)); break;
    case "setTolerance":
      n.dqRules = n.dqRules.map((r) => r.id !== f.ruleId ? r : { ...r, links: r.links.map((l) => (l.cdeId === f.cdeId ? { ...l, tolerance: f.tolerance } : l)) });
      break;
    case "fixAiRule": {
      const gap = aiRuleGaps(n).find((g) => g.id === f.gapId && g.ruleId === f.ruleId);
      if (gap) applyAiGap(n, gap);
      break;
    }
  }
  n.version += 1;
  return n;
}

/**
 * Applies every available auto-fix, round after round: each round applies all the fixes found, then looks again
 * (a fix can open the next one). Stops when no fix is left or a round did not reduce the findings, so there is no
 * fixed cap on how many fixes it can apply (300 imported items need 300+). `maxRounds` is only a safety net. Pure.
 */
export function applyAllAutoFixes(m: ModelState, maxRounds = 25): ModelState {
  let cur = m;
  let count = findWeaknesses(cur);
  for (let round = 0; round < maxRounds; round++) {
    const fixes = count.map((w) => w.autoFix).filter((f): f is NonNullable<typeof f> => !!f);
    if (!fixes.length) break;
    let next = cur;
    for (const f of fixes) next = applyAutoFix(next, f);
    const after = findWeaknesses(next);
    if (after.length >= count.length) break;
    cur = next;
    count = after;
  }
  return cur;
}
