import type { ArtefactStatus, DataFlow, DataSystem, GlossaryTerm } from "./types";

type T = Omit<GlossaryTerm, "history" | "updated" | "reviewDue"> & { updated: string; reviewDue: string };
const term = (t: T): GlossaryTerm => ({ ...t, history: [{ at: t.updated, status: t.status, note: `Recorded as ${t.status}` }] });

/** Business glossary of the Halvard Group demo. Dates are ISO; some reviews are deliberately overdue. */
export const TERMS: GlossaryTerm[] = [
  term({ id: "t-revenue", name: "Net Revenue", definition: "Invoiced sales value less returns, discounts and rebates, recognised when control of goods passes to the customer.", domain: "Sales", status: "Approved", ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-rev"], synonyms: ["Net sales"], classification: "Confidential", updated: "2026-03-10", reviewDue: "2027-03-10" }),
  term({ id: "t-margin", name: "Gross Margin", definition: "Net revenue minus cost of goods sold, expressed as value and as a percentage of net revenue.", domain: "Sales", status: "Approved", ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-margin"], synonyms: [], classification: "Confidential", updated: "2025-09-02", reviewDue: "2026-09-02" }),
  term({ id: "t-customer", name: "Customer", definition: "A legal entity or person that has placed at least one order and holds an active account in the customer master.", domain: "Customer", status: "Approved", ownerRoleId: "r-cust-owner", stewardRoleId: "r-fin-steward", cdeIds: ["cde-cust-id", "cde-cust-acct"], synonyms: ["Client", "Account"], classification: "Confidential", updated: "2026-05-18", reviewDue: "2027-05-18" }),
  term({ id: "t-segment", name: "Customer Segment", definition: "Commercial grouping of customers by size and channel used for pricing and reporting.", domain: "Customer", status: "In review", ownerRoleId: null, stewardRoleId: null, cdeIds: ["cde-seg"], synonyms: [], classification: "Internal", updated: "2026-10-30", reviewDue: "2027-10-30" }),
  term({ id: "t-tier", name: "Customer Tier", definition: "Service level assigned to a customer (Gold, Silver, Bronze) based on trailing 12-month revenue.", domain: "Sales", status: "Draft", ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-tier"], synonyms: [], classification: "Internal", updated: "2026-11-02", reviewDue: "2027-11-02" }),
  term({ id: "t-stock", name: "Inventory on Hand", definition: "Physical quantity of saleable stock at a warehouse at the end of the day, excluding goods in transit and quarantined stock.", domain: "Supply Chain", status: "In review", ownerRoleId: null, stewardRoleId: "r-sc-steward", cdeIds: ["cde-stock"], synonyms: ["Stock on hand"], classification: "Internal", updated: "2026-11-12", reviewDue: "2027-11-12" }),
  term({ id: "t-leadtime", name: "Supplier Lead Time", definition: "Calendar days between purchase order confirmation and goods receipt at the receiving warehouse.", domain: "Supply Chain", status: "In review", ownerRoleId: null, stewardRoleId: "r-sc-steward", cdeIds: ["cde-leadtime"], synonyms: [], classification: "Internal", updated: "2026-09-21", reviewDue: "2027-09-21" }),
  term({ id: "t-safety", name: "Safety Stock", definition: "Buffer quantity held to cover demand and supply variability for a target service level.", domain: "Supply Chain", status: "Approved", ownerRoleId: "r-hodg", stewardRoleId: "r-sc-steward", cdeIds: ["cde-safety"], synonyms: [], classification: "Internal", updated: "2026-02-01", reviewDue: "2027-02-01" }),
  term({ id: "t-gl", name: "GL Account Balance", definition: "Closing balance of a general ledger account for an accounting period after period-end adjustments.", domain: "Finance", status: "Approved", ownerRoleId: "r-fin-owner", stewardRoleId: "r-fin-steward", cdeIds: ["cde-gl"], synonyms: [], classification: "Confidential", updated: "2026-01-15", reviewDue: "2027-01-15" }),
  term({ id: "t-entity", name: "Legal Entity", definition: "A registered company of the group that prepares its own statutory accounts.", domain: "Finance", status: "Approved", ownerRoleId: "r-fin-owner", stewardRoleId: "r-fin-steward", cdeIds: ["cde-entity"], synonyms: ["Company code"], classification: "Public", updated: "2026-04-03", reviewDue: "2027-04-03" }),
  term({ id: "t-provision", name: "Bad Debt Provision", definition: "Expected credit loss on trade receivables estimated from ageing buckets and customer risk.", domain: "Finance", status: "Approved", ownerRoleId: "r-fin-owner", stewardRoleId: "r-fin-steward", cdeIds: ["cde-provision"], synonyms: [], classification: "Restricted", updated: "2026-08-24", reviewDue: "2027-08-24" }),
  term({ id: "t-discount", name: "Discount Rate (legacy)", definition: "Old definition of discount as list-price reduction only; replaced by Net Revenue deductions.", domain: "Sales", status: "Deprecated", ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-discount"], synonyms: [], classification: "Internal", updated: "2026-06-30", reviewDue: "2027-06-30" }),
  term({ id: "t-order", name: "Sales Order", definition: "A confirmed customer request for goods with quantities, prices and delivery terms, identified by the Order Identifier.", domain: "Sales", status: "Approved", ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-order", "cde-ccy"], synonyms: ["Order"], classification: "Internal", updated: "2026-07-07", reviewDue: "2027-07-07" }),
  term({ id: "t-country", name: "Ship-to Country", definition: "ISO 3166-1 alpha-2 code of the delivery address country, taken from the country reference list.", domain: "Sales", status: "Approved", ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-ctry"], synonyms: [], classification: "Public", updated: "2026-03-12", reviewDue: "2027-03-12" }),
  term({ id: "t-forecast", name: "Demand Forecast", definition: "Statistical plus consensus forecast of units by product family and month for the next 18 months.", domain: "Sales", status: "Draft", ownerRoleId: null, stewardRoleId: "r-sales-steward", cdeIds: ["cde-forecast"], synonyms: [], classification: "Confidential", updated: "2026-11-10", reviewDue: "2027-11-10" }),
  term({ id: "t-supplier", name: "Supplier", definition: "A vendor approved in the supplier master from which the group purchases goods or services.", domain: "Supply Chain", status: "Approved", ownerRoleId: "r-hodg", stewardRoleId: "r-sc-steward", cdeIds: ["cde-contract-end", "cde-po"], synonyms: ["Vendor"], classification: "Internal", updated: "2026-05-05", reviewDue: "2027-05-05" }),
];

const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

/** Systems of the demo landscape, from where data is created to where it is used. */
/** Plant and logistics systems for batch and material traceability (added in the overnight round 5). */
export const TRACE_SYSTEMS: DataSystem[] = [
  { id: "s-srm", name: "Supplier portal", layer: "Source", tech: "Supplier collaboration portal", kind: "saas", personalData: false, nis2Status: "not-assessed", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Internal" },
  { id: "s-mes", name: "Manufacturing execution (MES)", layer: "Source", tech: "MES", kind: "custom", personalData: false, nis2Status: "may-be-in-scope", nis2Access: "no", nis2Vulnerabilities: "unknown", nis2Encryption: "no", nis2IncidentHandling: "yes", nis2SupplierSecurity: "unknown", suppliers: [{ name: "Plant automation integrator" }], custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: ago(430), classification: "Internal" },
  { id: "s-tms", name: "Shipping and transport", layer: "Consumption", tech: "Transport management", kind: "saas", personalData: false, nis2Status: "not-assessed", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Internal" },
];

/**
 * Where batch and material numbers travel. The supplier lot is keyed by hand from the delivery note into the ERP,
 * and the batch number is not passed on to shipping: two recall-readiness gaps. The material number is clean.
 */
export function TRACE_FLOWS(): DataFlow[] {
  return [
    { id: "f13", from: "s-srm", to: "s-erp", cdeIds: ["cde-batch"], mode: "Manual", controlled: false },
    { id: "f14", from: "s-erp", to: "s-mes", cdeIds: ["cde-material", "cde-batch"], mode: "Automated", controlled: true },
    { id: "f15", from: "s-mes", to: "s-wms", cdeIds: ["cde-material", "cde-batch"], mode: "Automated", controlled: true },
    { id: "f16", from: "s-wms", to: "s-tms", cdeIds: ["cde-material"], mode: "Automated", controlled: false },
  ];
}

export const SYSTEMS: DataSystem[] = [
  { id: "s-erp", name: "ERP (finance & orders)", layer: "Source", tech: "SAP S/4HANA", kind: "erp", personalData: true, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes", suppliers: [{ name: "SAP SE", securityReviewedOn: ago(150) }], custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: ago(140), classification: "Restricted" },
  { id: "s-crm", name: "CRM", layer: "Source", tech: "Salesforce", kind: "crm", personalData: true, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Confidential" },
  { id: "s-wms", name: "Warehouse management", layer: "Source", tech: "Manhattan WMS", kind: "wms", personalData: false, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "no", nis2Encryption: "yes", nis2IncidentHandling: "unknown", nis2SupplierSecurity: "unknown", suppliers: [{ name: "Manhattan Associates", securityReviewedOn: ago(420) }], custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: ago(200), classification: "Internal" },
  { id: "s-plan", name: "Demand planning", layer: "Source", tech: "Planning spreadsheets", kind: "other", personalData: false, nis2Status: "not-assessed", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Confidential" },
  { id: "s-mdm", name: "Customer & supplier MDM hub", layer: "Integration", tech: "MDM hub", kind: "mdm", personalData: true, nis2Status: "not-assessed", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Confidential" },
  { id: "s-etl", name: "Integration pipelines", layer: "Integration", tech: "ELT orchestration", kind: "integration", personalData: true, nis2Status: "not-assessed", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Restricted" },
  { id: "s-dwh", name: "Enterprise data warehouse", layer: "Storage", tech: "Cloud warehouse", kind: "data-warehouse", personalData: true, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Restricted" },
  { id: "s-lake", name: "Analytics lake", layer: "Storage", tech: "Object storage", kind: "data-warehouse", personalData: true, nis2Status: "out-of-scope", custodianRoleId: "r-architect", recoveryTested: false, classification: "Confidential" },
  { id: "s-board", name: "Board KPI pack", layer: "Consumption", tech: "BI dashboards", kind: "bi", personalData: false, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Confidential" },
  { id: "s-stat", name: "Statutory accounts", layer: "Consumption", tech: "Consolidation tool", kind: "bi", personalData: false, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Restricted" },
  { id: "s-inv", name: "Inventory report", layer: "Consumption", tech: "BI dashboards", kind: "bi", personalData: false, nis2Status: "out-of-scope", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Internal" },
  { id: "s-ai", name: "Churn & pricing models", layer: "Consumption", tech: "ML platform", kind: "custom", personalData: false, nis2Status: "not-assessed", custodianRoleId: "r-ai-lead", recoveryTested: true, classification: "Confidential" },
  ...TRACE_SYSTEMS,
];

export const FLOWS: DataFlow[] = [
  { id: "f1", from: "s-erp", to: "s-etl", cdeIds: ["cde-rev", "cde-gl", "cde-order", "cde-ccy", "cde-provision", "cde-opex", "cde-price"], mode: "Automated", controlled: true },
  { id: "f2", from: "s-crm", to: "s-mdm", cdeIds: ["cde-cust-id", "cde-cust-acct", "cde-seg", "cde-tier"], mode: "Automated", controlled: true },
  { id: "f3", from: "s-wms", to: "s-etl", cdeIds: ["cde-stock", "cde-safety"], mode: "Automated", controlled: true },
  { id: "f4", from: "s-plan", to: "s-lake", cdeIds: ["cde-forecast"], mode: "Automated", controlled: true },
  { id: "f5", from: "s-mdm", to: "s-etl", cdeIds: ["cde-cust-id", "cde-seg", "cde-tier"], mode: "Automated", controlled: true },
  { id: "f6", from: "s-etl", to: "s-dwh", cdeIds: ["cde-rev", "cde-gl", "cde-order", "cde-ccy", "cde-provision", "cde-opex", "cde-cust-id", "cde-seg", "cde-stock", "cde-price"], mode: "Automated", controlled: true },
  { id: "f7", from: "s-dwh", to: "s-stat", cdeIds: ["cde-rev", "cde-gl", "cde-provision", "cde-opex"], mode: "Automated", controlled: true },
  { id: "f8", from: "s-dwh", to: "s-board", cdeIds: ["cde-rev", "cde-seg", "cde-price"], mode: "Automated", controlled: false },
  { id: "f9", from: "s-dwh", to: "s-inv", cdeIds: ["cde-stock"], mode: "Automated", controlled: false },
  { id: "f10", from: "s-lake", to: "s-board", cdeIds: ["cde-forecast"], mode: "Manual", controlled: true },
  { id: "f11", from: "s-dwh", to: "s-ai", cdeIds: ["cde-cust-id", "cde-seg", "cde-tier", "cde-price"], mode: "Automated", controlled: true },
  { id: "f12", from: "s-crm", to: "s-stat", cdeIds: ["cde-seg"], mode: "Manual", controlled: false },
  ...TRACE_FLOWS(),
];

/** Artefact register status of the demo: governance basics exist, newer disciplines are thin. */
export const ARTEFACTS: Record<string, ArtefactStatus> = {
  "gov-charter": "Approved", "gov-policy": "Approved", "gov-roles": "Draft", "gov-comms": "Draft",
  "arc-edm": "Draft", "arc-target": "Missing", "arc-flows": "Draft", "arc-review": "Approved",
  "mod-standards": "Approved", "mod-logical": "Draft", "mod-repo": "Missing",
  "ops-retention": "Draft", "ops-recovery": "Approved", "ops-runbook": "Approved",
  "sec-class": "Approved", "sec-access": "Draft", "sec-pii": "Missing",
  "int-contracts": "Missing", "int-recon": "Draft", "int-onboard": "Approved",
  "doc-fileplan": "Missing", "doc-hold": "Draft", "doc-taxonomy": "Missing",
  "mdm-sor": "Approved", "mdm-match": "Draft", "mdm-codes": "Draft",
  "bi-inventory": "Draft", "bi-certified": "Missing", "bi-selfservice": "Missing",
  "meta-glossary": "Approved", "meta-catalog": "Draft", "meta-lineage": "Draft",
  "dq-rules": "Approved", "dq-scorecard": "Approved", "dq-process": "Approved",
  "ai-inventory": "Draft", "ai-datasheets": "Draft", "ai-bias": "Missing",
};
