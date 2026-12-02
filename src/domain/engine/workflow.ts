import type { ModelState, Severity, Workflow } from "../types";
import { getRole, isVacant, needsPerson, COMPLIANCE_WINDOW_HOURS } from "./helpers";

export interface WorkflowWarning { stepId?: string; severity: Severity; kind: "dead_end" | "no_escalation" | "sla_window" | "vacant_owner" | "name_person" | "total_sla"; message: string }

export const totalSla = (wf: Workflow) => wf.steps.reduce((a, s) => a + s.slaHours, 0);

export function workflowWarnings(m: ModelState, wf: Workflow): WorkflowWarning[] {
  const proc = m.processes.find((p) => p.id === wf.processId);
  const out: WorkflowWarning[] = [];
  wf.steps.forEach((s, i) => {
    const role = getRole(m, s.roleId);
    const vacant = isVacant(role);
    const backupFilled = role?.backupRoleId && !isVacant(getRole(m, role.backupRoleId));
    if (!s.escalationRoleId) {
      if (vacant && !backupFilled) out.push({ stepId: s.id, severity: "critical", kind: "dead_end", message: `Step ${i + 1} "${s.name}" is a dead end: owner vacant, no backup, no escalation path.` });
      else out.push({ stepId: s.id, severity: "medium", kind: "no_escalation", message: `Step ${i + 1} "${s.name}" has no escalation path.` });
    }
    if (vacant) out.push({ stepId: s.id, severity: backupFilled ? "medium" : "high", kind: "vacant_owner", message: `Step ${i + 1} "${s.name}" owner is vacant${backupFilled ? " (backup available)" : ""}.` });
    else if (needsPerson(role)) out.push({ stepId: s.id, severity: "low", kind: "name_person", message: `Step ${i + 1} "${s.name}": name the person in ${role?.name ?? "this role"}.` });
    if (proc?.regulatory && s.slaHours > COMPLIANCE_WINDOW_HOURS) out.push({ stepId: s.id, severity: "high", kind: "sla_window", message: `Step ${i + 1} SLA ${s.slaHours}h exceeds the ${COMPLIANCE_WINDOW_HOURS}h compliance window.` });
  });
  const tot = totalSla(wf);
  if (proc?.regulatory && tot > COMPLIANCE_WINDOW_HOURS) out.push({ severity: "medium", kind: "total_sla", message: `End-to-end SLA ${tot}h exceeds the ${COMPLIANCE_WINDOW_HOURS}h compliance window.` });
  return out;
}
