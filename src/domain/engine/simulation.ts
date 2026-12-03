import type { ModelState, RiskLevel, Scenario, SimEvent, SimulationResult, SimulationRun, Weakness } from "../types";
import { checkRaciRow } from "./raci";
import { clamp, getRole, officeLabel, roleLabel } from "./helpers";

const RISK: RiskLevel[] = ["Low", "Medium", "High", "Critical"];

/** Runs a scenario step-by-step against the current model. Pure and deterministic. */
export function simulate(m: ModelState, sc: Scenario, choices: Record<string, string>): SimulationResult {
  const vacated = new Set(sc.vacateRoleIds ?? []);
  const vacant = (id?: string | null) => { const r = getRole(m, id); return !r || !r.holder || vacated.has(r.id); };
  const label = (id?: string | null) => (id && vacated.has(id) ? `${getRole(m, id)?.name ?? id} – VACANT (departed)` : roleLabel(m, id));
  const events: SimEvent[] = [];
  const bottlenecks: string[] = [];
  const weaknesses: Weakness[] = [];
  const proc = m.processes.find((p) => p.id === sc.processId);
  const wf = m.workflows.find((w) => w.processId === sc.processId);
  let t = 0, clarity = 100, riskShift = 0, unresolved = false;
  const push = (e: SimEvent) => events.push(e);
  const weak = (w: Omit<Weakness, "id">) => weaknesses.push({ ...w, id: `sim-${sc.id}-${weaknesses.length}` });

  push({ t, actor: "Monitoring", action: sc.trigger, kind: "info" });

  // CDE ownership
  if (sc.cdeId) {
    const cde = m.cdes.find((c) => c.id === sc.cdeId);
    if (cde) {
      if (!cde.ownerRoleId || vacant(cde.ownerRoleId)) {
        t += 24; clarity -= 25;
        bottlenecks.push(`${cde.name} has no accountable owner`);
        push({ t, actor: officeLabel(m), action: `No owner for "${cde.name}" — searching for accountable party (+24h).`, kind: "bottleneck" });
        weak({ category: "CDE ownership", severity: "critical", title: `Unowned CDE: ${cde.name}`, evidence: `Stress-test ${sc.code}: no owner could act.`, impact: "Nobody can take or defend decisions on the data element; fixes and sign-offs stall.", fix: "Assign a named data owner.", link: { to: "/design", tab: "model" } });
      } else push({ t, actor: label(cde.ownerRoleId), action: `Owner of "${cde.name}" notified.`, kind: "info" });
      if (sc.requireLineage && cde.lineageCoverage < sc.requireLineage) {
        t += 48; clarity -= 10;
        bottlenecks.push(`Lineage coverage of ${cde.name} only ${cde.lineageCoverage}%`);
        push({ t, actor: label("r-custodian"), action: `Lineage coverage ${cde.lineageCoverage}% below ${sc.requireLineage}% — manual tracing required (+48h).`, kind: "delay" });
      }
    }
  }

  // RACI accountability
  if (proc) {
    const rc = checkRaciRow(m, proc.id);
    if (rc.aRoles.length === 1) push({ t, actor: label(rc.aRoles[0]), action: `Accountable for "${proc.name}" confirmed.`, kind: "info" });
    else if (rc.aRoles.length > 1) {
      t += 48; clarity -= 25;
      bottlenecks.push(`Multiple accountable roles on "${proc.name}"`);
      push({ t, actor: rc.aRoles.map((a) => label(a)).join(" vs "), action: "Decision conflict: multiple A roles contest the decision (+48h).", kind: "delay" });
      weak({ category: "RACI", severity: "high", title: `Multiple A on ${proc.name}`, evidence: `Stress-test ${sc.code}: decision conflict added 48h.`, impact: "Unclear accountability: decisions are contested and delayed.", fix: "Keep a single Accountable role.", link: { to: "/design", tab: "raci" } });
    } else {
      t += 72; clarity -= 40;
      bottlenecks.push(`No accountable role on "${proc.name}"`);
      push({ t, actor: "Data Governance Council", action: "No A defined — escalated to Council, waiting for next sitting (+72h).", kind: "escalation" });
      weak({ category: "RACI", severity: "critical", title: `No A on ${proc.name}`, evidence: `Stress-test ${sc.code}: escalation to Council added 72h.`, impact: "No one is accountable for the outcome; decisions default to the council and wait.", fix: "Assign one Accountable role.", link: { to: "/design", tab: "raci" } });
    }
    if (rc.rRoles.length && rc.rRoles.every((r) => vacant(r))) {
      const withBackup = rc.rRoles.map((r) => getRole(m, r)?.backupRoleId).find((b) => b && !vacant(b));
      if (withBackup) { t += 24; push({ t, actor: label(withBackup), action: "Responsible role vacant — backup takes over (+24h).", kind: "delay" }); }
      else { t += 48; clarity -= 15; bottlenecks.push(`Responsible role vacant on "${proc.name}"`); push({ t, actor: "—", action: "Responsible role vacant and no backup (+48h).", kind: "bottleneck" }); }
    } else if (!rc.rRoles.length) { t += 24; clarity -= 10; bottlenecks.push(`No R on "${proc.name}"`); push({ t, actor: proc.name, action: "No Responsible role defined (+24h).", kind: "bottleneck" }); }
  }

  const steps = wf?.steps ?? [];
  const dpAt = (i: number) => sc.decisionPoints.filter((d) => Math.min(d.afterStep, Math.max(steps.length - 1, 0)) === i);

  if (steps.length === 0 && !unresolved) {
    unresolved = true; clarity -= 30;
    bottlenecks.push(`No workflow defined for "${proc?.name ?? sc.processId}"`);
    push({ t, actor: proc?.name ?? "Process", action: "No workflow defined for this process — the scenario cannot progress.", kind: "failure" });
    weak({ category: "Workflow", severity: "critical", title: `No workflow for ${proc?.name ?? "this process"}`, evidence: `Stress-test ${sc.code}: outcome Unresolved.`, impact: "Nobody knows which steps to follow, so the issue stays open.", fix: "Create a workflow for the process with an owner and a deadline for each step.", link: { to: "/configure", tab: "workflows" } });
  }

  for (let i = 0; i < steps.length && !unresolved; i++) {
    const s = steps[i]!;
    let actorId: string | undefined = s.roleId;
    let duration = s.slaHours;
    if (vacant(s.roleId)) {
      const backup = getRole(m, s.roleId)?.backupRoleId;
      const queue = vacated.has(s.roleId) ? 1.5 : 1;
      if (backup && !vacant(backup)) {
        actorId = backup; duration += 24;
        push({ t, actor: label(backup), action: `"${s.name}": owner vacant, backup acts (+24h).`, kind: "delay" });
      } else if (s.escalationRoleId && !vacant(s.escalationRoleId)) {
        const wait = (s.escalateAfterHours ?? s.slaHours) * queue;
        t += wait;
        bottlenecks.push(`"${s.name}" stalled: ${getRole(m, s.roleId)?.name} vacant without backup`);
        push({ t, actor: label(s.escalationRoleId), action: `"${s.name}" stalled ${Math.round(wait)}h (vacant, no backup) — escalated.`, kind: "escalation" });
        actorId = s.escalationRoleId; clarity -= 10;
        weak({ category: "Vacancy", severity: "high", title: `${getRole(m, s.roleId)?.name} vacant without backup`, evidence: `Stress-test ${sc.code}: step stalled ${Math.round(wait)}h.`, impact: "Single point of failure: work stops when one person is unavailable.", fix: "Fill the role or assign a backup.", link: { to: "/design", tab: "roles" } });
      } else {
        t += s.slaHours;
        unresolved = true; clarity -= 30;
        bottlenecks.push(`Dead end at "${s.name}"`);
        push({ t, actor: label(s.roleId), action: `"${s.name}": owner vacant, no backup, no escalation path — process dead-ends.`, kind: "failure" });
        weak({ category: "Workflow", severity: "critical", title: `Dead end in ${wf?.name}: ${s.name}`, evidence: `Stress-test ${sc.code}: outcome Unresolved.`, impact: "The process cannot complete; the issue stays open with no owner.", fix: "Fill the role, add a backup or add an escalation path.", link: { to: "/configure", tab: "workflows" } });
        break;
      }
    }
    const cap = getRole(m, actorId)?.capacity ?? 100;
    if (cap < 50) {
      duration *= 1.5;
      bottlenecks.push(`${getRole(m, actorId)?.name} at ${cap}% availability`);
      push({ t, actor: label(actorId), action: `Low availability (${cap}%) — step duration ×1.5.`, kind: "bottleneck" });
    }
    if (s.escalateAfterHours && duration > s.escalateAfterHours) {
      if (s.escalationRoleId) {
        // Escalation adds oversight; it does not make the work itself shorter.
        push({ t: t + s.escalateAfterHours, actor: label(s.escalationRoleId), action: `"${s.name}" exceeded ${s.escalateAfterHours}h — escalation fired; ${label(s.escalationRoleId)} now follows the step to completion.`, kind: "escalation" });
      }
    } else if (!s.escalationRoleId && duration > s.slaHours) {
      bottlenecks.push(`"${s.name}" overran SLA with no escalation`);
    }
    t += duration;
    push({ t, actor: label(actorId), action: `Completed "${s.name}" (${Math.round(duration)}h).`, kind: "info" });

    for (const dp of dpAt(i)) {
      const choice = choices[dp.id];
      const opt = dp.options.find((o) => o.id === choice);
      if (!opt) return finish(dp);
      t = Math.max(0, t + opt.hoursDelta); riskShift += opt.riskDelta; clarity += opt.clarityDelta;
      push({ t, actor: "Decision", action: `${opt.label} — ${opt.note}`, kind: "decision", decisionId: dp.id });
    }
  }
  if (!unresolved) push({ t, actor: proc?.name ?? "Process", action: "Scenario resolved.", kind: "resolved" });
  return finish();

  function finish(pending?: SimulationResult["pendingDecision"]): SimulationResult {
    const ratio = t / sc.deadlineHours;
    let idx = ratio <= 0.6 ? 0 : ratio <= 1 ? 1 : ratio <= 1.5 ? 2 : 3;
    idx = Math.max(0, Math.min(3, idx + riskShift));
    if (unresolved) idx = 3;
    const cl = clamp(clarity);
    const score = Math.round(clamp(100 - Math.max(0, ratio - 0.5) * 50 - (100 - cl) * 0.35 - bottlenecks.length * 4 - riskShift * 5 - (unresolved ? 40 : 0)));
    if (t > sc.deadlineHours && !unresolved) weak({ category: "Timeliness", severity: "high", title: `${sc.title}: deadline missed`, evidence: `${Math.round(t)}h vs ${sc.deadlineHours}h deadline.`, impact: "Commitments to users and stakeholders are missed.", fix: "Shorten SLAs, add escalation or raise capacity.", link: { to: "/configure", tab: "workflows" } });
    return { events, ...(pending ? { pendingDecision: pending } : {}), totalHours: Math.round(t), deadlineHours: sc.deadlineHours, regulatoryRisk: RISK[idx]!, clarity: cl, bottlenecks, score, outcome: unresolved ? "Unresolved" : "Resolved", weaknesses };
  }
}

/** Runs with default choices (first option) for stress tests. */
export function defaultChoices(sc: Scenario): Record<string, string> {
  return Object.fromEntries(sc.decisionPoints.map((d) => [d.id, d.options[0]!.id]));
}

const sameChoices = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
};

/**
 * The run to compare a newly saved run with: the latest earlier run of the same scenario that took
 * the same decisions. Runs on other branches or saved later (for example by "Run all") are ignored.
 */
export function comparisonBaseline(runs: SimulationRun[], currentId: string | null | undefined): SimulationRun | undefined {
  const idx = runs.findIndex((r) => r.id === currentId);
  if (idx < 0) return undefined;
  const cur = runs[idx]!;
  for (let i = idx - 1; i >= 0; i--) {
    const r = runs[i]!;
    if (r.scenarioId === cur.scenarioId && sameChoices(r.choices, cur.choices)) return r;
  }
  return undefined;
}

/** Plain outcome for people: an issue closed after the deadline is not a success. */
export function outcomeLabel(r: Pick<SimulationResult, "outcome" | "totalHours" | "deadlineHours">): "Unresolved" | "Resolved late" | "Resolved on time" {
  if (r.outcome !== "Resolved") return "Unresolved";
  return r.totalHours > r.deadlineHours ? "Resolved late" : "Resolved on time";
}

export function outcomeVariant(r: Pick<SimulationResult, "outcome" | "totalHours" | "deadlineHours">): "secondary" | "outline" | "destructive" {
  const l = outcomeLabel(r);
  return l === "Unresolved" ? "destructive" : l === "Resolved late" ? "outline" : "secondary";
}
