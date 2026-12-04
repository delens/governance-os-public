import { alignKpisToModel } from "../engine/metrics";
import type { DataSystem, DQRule, ModelState } from "../types";
import { syncLineage } from "../engine/lineage";
import { buildNordvik } from "./nordvik";

/**
 * Nordvik's batch traceability, kept apart from nordvik.ts: a governed lot number that travels from the ERP
 * through production and the warehouse to shipping, every hop automated and reconciled.
 */
export function withNordvikTraceability(m: ModelState): ModelState {
  if (m.cdes.some((c) => c.id === "cde-lot")) return m;
  const systems: DataSystem[] = [
    { id: "s-mes", name: "Production execution", layer: "Source", tech: "Plant MES", kind: "custom", personalData: false, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Internal" },
    { id: "s-tms", name: "Transport management", layer: "Consumption", tech: "Transport management", kind: "saas", personalData: false, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Internal" },
  ];
  m.systems = [...m.systems, ...systems];
  m.cdes = [...m.cdes, { id: "cde-lot", name: "Batch / lot number", domain: "Operations", ownerRoleId: "r-ops-owner", stewardRoleId: "r-ops-steward", regulatoryReports: [], lineageCoverage: 100, certified: true }];
  const lotRule: DQRule = {
    id: "q-lot-complete", kind: "business", name: "Every produced pallet carries a lot number", dimension: "Completeness",
    check: "Each production order receipt and each shipped pallet has a lot number from the ERP lot series.",
    threshold: 99.5, target: 100, acceptable: 99.8, passRate: 99.9, links: [{ cdeId: "cde-lot", tolerance: 99.5 }],
    remediation: "Hold the pallet at dispatch until the lot is scanned and linked to the production order.", ownerRoleId: "r-ops-owner",
  };
  const lotTech: DQRule = {
    id: "qt-mes-lot", kind: "technical", implementsRuleId: lotRule.id, name: "Production receipt has a lot number", dimension: "Completeness",
    check: `Implements "${lotRule.name}".`, threshold: lotRule.threshold, target: lotRule.target, acceptable: lotRule.acceptable, passRate: 99.9, links: [],
    remediation: "Block the receipt until the lot is scanned.", systemId: "s-mes", field: "production_receipt.lot_no", expression: "production_receipt.lot_no IS NOT NULL", technicalOwnerRoleId: "r-custodian",
  };
  m.dqRules = [...m.dqRules, lotRule, lotTech];
  const contract = (id: string) => ({ status: "agreed" as const, producerRoleId: "r-custodian", consumerRoleId: "r-ops-owner", schema: `Interface specification ${id.toUpperCase()} in the integration catalogue`, freshnessHours: 1, ruleIds: [lotRule.id], version: "1.0", changeNotice: "30 days' notice to the consumer owner" });
  m.flows = [
    ...m.flows,
    { id: "f-lot1", from: "s-erp", to: "s-mes", cdeIds: ["cde-lot"], mode: "Automated", controlled: true, contract: contract("f-lot1") },
    { id: "f-lot2", from: "s-mes", to: "s-wms", cdeIds: ["cde-lot"], mode: "Automated", controlled: true, contract: contract("f-lot2") },
    { id: "f-lot3", from: "s-wms", to: "s-tms", cdeIds: ["cde-lot"], mode: "Automated", controlled: true, contract: contract("f-lot3") },
  ];
  syncLineage(m);
  return m;
}

/** The completed example as loaded from Start here. */
export const buildNordvikExample = (base: ModelState): ModelState => {
  const m = withNordvikTraceability(buildNordvik(base));
  // Stored measure values and the last history point match what the finished model shows.
  alignKpisToModel(m);
  return m;
};
