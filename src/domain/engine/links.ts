import { missionById } from "../missions";
import type { Control, Kpi, KpiMetric, ModelState } from "../types";

/** Which mission a live KPI reports on. Manual KPIs without a live metric are not linked. */
export const METRIC_MISSION: Record<KpiMetric, string> = {
  ai_rules_covered: "protect",
  cde_owned: "decide", steward_util: "decide",
  cde_certified: "trust", open_critical_dq: "trust", cde_rule_coverage: "trust", dq_sla_closure: "trust", dq_avg_resolution: "trust",
  lineage: "know", terms_approved: "know", cde_term_linked: "know",
  flows_controlled: "estate",
  artefacts_approved: "stick",
};

/** Which mission the built-in governance processes belong to (controls inherit it through their process). */
export const PROCESS_MISSION: Record<string, string> = {
  "p-policy": "decide",
  "p-dq": "trust", "p-cde-cert": "trust", "p-report-cert": "trust",
  "p-glossary": "know", "p-lineage": "know",
  "p-access": "protect", "p-retention": "protect", "p-ai-data": "protect",
  "p-onboard": "estate", "p-mdm": "estate",
};

/** The mission a measure or control would follow without an explicit choice. */
export const derivedMissionForKpi = (k: Kpi) => (k.metric ? missionById(METRIC_MISSION[k.metric]) : undefined);
export const derivedMissionForControl = (c: Control) => missionById(PROCESS_MISSION[c.linkedProcessId] ?? "");
/** An explicit mission wins; otherwise the live metric (KPIs) or the linked process (controls) decides. */
export const missionForKpi = (k: Kpi) => (k.missionId ? missionById(k.missionId) : undefined) ?? derivedMissionForKpi(k);
export const missionForControl = (c: Control) => (c.missionId ? missionById(c.missionId) : undefined) ?? derivedMissionForControl(c);
export const kpisForMission = (m: ModelState, missionId: string) => m.kpis.filter((k) => missionForKpi(k)?.id === missionId);
export const controlsForMission = (m: ModelState, missionId: string) => m.controls.filter((c) => missionForControl(c)?.id === missionId);
