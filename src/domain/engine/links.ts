import { missionById } from "../missions";
import type { Control, Kpi, KpiMetric, ModelState } from "../types";

/** Which mission a live KPI reports on. Manual KPIs without a live metric are not linked. */
export const METRIC_MISSION: Record<KpiMetric, string> = {
  cde_owned: "decide", steward_util: "decide",
  cde_certified: "trust", open_critical_dq: "trust", cde_rule_coverage: "trust",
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

export const missionForKpi = (k: Kpi) => (k.metric ? missionById(METRIC_MISSION[k.metric]) : undefined);
export const missionForControl = (c: Control) => missionById(PROCESS_MISSION[c.linkedProcessId] ?? "");
export const kpisForMission = (m: ModelState, missionId: string) => m.kpis.filter((k) => missionForKpi(k)?.id === missionId);
export const controlsForMission = (m: ModelState, missionId: string) => m.controls.filter((c) => missionForControl(c)?.id === missionId);
