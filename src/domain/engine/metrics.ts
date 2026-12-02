import { aiRulesCoverage } from "./ai-rules";
import { ruleCoveragePct } from "./dq";
import { effectiveArtefact } from "./delivery";
import type { Kpi, ModelState } from "../types";

export function kpiCurrent(m: ModelState, k: Kpi): number {
  const n = m.cdes.length || 1;
  switch (k.metric) {
    case "ai_rules_covered": return aiRulesCoverage(m);
    case "cde_owned": return Math.round((m.cdes.filter((c) => c.ownerRoleId).length / n) * 100);
    case "cde_certified": return Math.round((m.cdes.filter((c) => c.certified).length / n) * 100);
    case "lineage": {
      const reg = m.cdes.filter((c) => c.regulatoryReports.length);
      return Math.round(reg.reduce((a, c) => a + c.lineageCoverage, 0) / (reg.length || 1));
    }
    case "open_critical_dq": return m.dqIssues.filter((i) => i.severity === "critical" && i.stage !== "Closed").length;
    case "steward_util": {
      const st = m.roles.filter((r) => r.bodyId === "b-stewards" && r.holder);
      return Math.round(st.reduce((a, r) => a + (100 - r.capacity), 0) / (st.length || 1));
    }
    case "cde_rule_coverage": return ruleCoveragePct(m);
    case "terms_approved": return (m.terms ?? []).filter((t) => t.status === "Approved").length;
    case "cde_term_linked": {
      const linked = new Set((m.terms ?? []).filter((t) => t.status === "Approved").flatMap((t) => t.cdeIds));
      return Math.round((m.cdes.filter((c) => linked.has(c.id)).length / n) * 100);
    }
    case "flows_controlled": {
      const f = m.flows ?? [];
      return f.length ? Math.round((f.filter((x) => x.controlled).length / f.length) * 100) : 0;
    }
    case "artefacts_approved": {
      const ids = Object.keys(m.artefacts ?? {});
      return ids.length ? Math.round((ids.filter((id) => effectiveArtefact(m, id) === "Approved").length / ids.length) * 100) : 0;
    }
    default: return k.current;
  }
}

export type Rag = "green" | "amber" | "red";
export function kpiRag(m: ModelState, k: Kpi): Rag {
  const c = kpiCurrent(m, k);
  if (k.direction === "higher") {
    if (c >= k.target) return "green";
    return c >= k.target * 0.85 ? "amber" : "red";
  }
  if (c <= k.target) return "green";
  return c <= (k.target === 0 ? 1 : k.target * 1.2) ? "amber" : "red";
}

export const pctOwned = (m: ModelState) => Math.round((m.cdes.filter((c) => c.ownerRoleId).length / (m.cdes.length || 1)) * 100);
