/**
 * "Nordvik Components": a fictional mid-size manufacturing and distribution company.
 * buildNordvik() takes the model a person gets from "Start my own model" and fills every
 * section with realistic, internally consistent values: no vacant roles, a RACI with one
 * Accountable per process, catalogue, quality rules and issues, AI rules, controls, measures
 * and every mission item ticked and evidenced; all but two are approved by a second person (two stay in the review queue on purpose).
 *
 * Used by e2e/full-journey.spec.ts and by "Load a fully completed example" (loaded on demand, so it stays out of the first bundle).
 */
import type { CostDriver, DQIssue, DQRule, DQRuleLink, ModelState, RaciValue } from "../types";
import { bandsFromMinimum } from "../engine/dq";
import { assignPerson, addRoleTo } from "../starter-roles";
import { ITEM_GUIDES } from "../item-guides";
import { PRACTICE_ACTIVITIES, PRACTICE_METRICS } from "../practice";
import { KNOWLEDGE_AREAS } from "../knowledge";
import {
  approveItem, deliverFully, recordOptions, requestActivityStatus, requestArtefactStatus, reviewerOptions, setEvidence, validateEvidence,
} from "../engine/delivery";
import { liveMetricValue } from "../engine/practice";
import { SEED_PROCESSES } from "../seed";

const DAY = 86400000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

export const NORDVIK = { orgName: "Nordvik Components", officeName: "Nordvik Data Office" } as const;

const PEOPLE: Record<string, [string, number]> = {
  "r-cdo": ["Ingrid Solberg", 50], "r-hodg": ["Mats Lindqvist", 70], "r-sales-owner": ["Henrik Dahl", 20], "r-fin-owner": ["Astrid Nygaard", 20],
  "r-ops-owner": ["Lars Eriksen", 20], "r-hr-owner": ["Sofie Haugen", 20], "r-sc-owner": ["Tomas Brandt", 20],
  "r-sales-steward": ["Nora Vik", 50], "r-fin-steward": ["Jonas Hammar", 60], "r-ops-steward": ["Kari Moen", 60], "r-hr-steward": ["Emil Strand", 50],
  "r-sc-steward": ["Petra Lund", 60], "r-custodian": ["Anders Berg", 60], "r-dpo": ["Elena Marković", 40], "r-infosec": ["Oskar Bakke", 60],
  "r-ai-lead": ["Maja Olsen", 40], "r-process": ["Gunnar Ruud", 30],
};

/** One row per process: [A, R..., C..., I...] role ids. Exactly one A each. */
const RACI: Record<string, { A: string; R: string[]; C: string[]; I: string[] }> = {
  "p-glossary": { A: "r-hodg", R: ["r-fin-steward", "r-sales-steward"], C: ["r-fin-owner", "r-sales-owner"], I: ["r-cdo"] },
  "p-dq": { A: "r-ops-owner", R: ["r-ops-steward", "r-sc-steward"], C: ["r-custodian", "r-hodg"], I: ["r-cdo"] },
  "p-cde-cert": { A: "r-cdo", R: ["r-hodg", "r-fin-steward"], C: ["r-fin-owner", "r-sales-owner", "r-sc-owner"], I: ["r-dpo"] },
  "p-lineage": { A: "r-custodian", R: ["r-sc-steward", "r-ops-steward"], C: ["r-hodg"], I: ["r-ops-owner"] },
  "p-policy": { A: "r-cdo", R: ["r-hodg"], C: ["r-dpo", "r-infosec"], I: ["r-fin-owner", "r-sales-owner", "r-ops-owner"] },
  "p-onboard": { A: "r-hodg", R: ["r-custodian", "r-sc-steward"], C: ["r-infosec", "r-dpo"], I: ["r-cdo"] },
  "p-access": { A: "r-infosec", R: ["r-custodian"], C: ["r-hr-owner", "r-fin-owner"], I: ["r-hodg"] },
  "p-mdm": { A: "r-sc-owner", R: ["r-sc-steward", "r-sales-steward"], C: ["r-custodian"], I: ["r-hodg"] },
  "p-report-cert": { A: "r-fin-owner", R: ["r-fin-steward"], C: ["r-hodg", "r-custodian"], I: ["r-cdo"] },
  "p-retention": { A: "r-dpo", R: ["r-hr-steward", "r-custodian"], C: ["r-hr-owner", "r-infosec"], I: ["r-cdo"] },
  "p-ai-data": { A: "r-ai-lead", R: ["r-hodg", "r-dpo"], C: ["r-infosec", "r-sales-owner"], I: ["r-cdo"] },
};

const NOTES = [
  "Approved by the steering committee on %D; minutes are filed in the Nordvik governance folder.",
  "Published on the intranet on %D and confirmed by the owner in the monthly data owners' meeting.",
  "Checked on %D by the data office: the record exists, has an owner and is in daily use.",
  "Signed off on %D after a walkthrough with the business owner; the evidence pack is in SharePoint.",
];

export function buildNordvik(base: ModelState): ModelState {
  const m = structuredClone(base);
  m.kind = "own";
  m.example = "nordvik";
  m.orgName = NORDVIK.orgName;
  m.officeName = NORDVIK.officeName;
  m.orgModel = "federated";

  // ---- roles: starter pack plus two Supply Chain roles, every post held by a named person
  if (!m.roles.some((r) => r.id === "r-sc-owner")) {
    const o = addRoleTo(m, { name: "Data Owner — Supply Chain", bodyId: "b-owners", domain: "Supply Chain", backupRoleId: "r-hodg" });
    const s = addRoleTo(m, { name: "Data Steward — Supply Chain", bodyId: "b-stewards", domain: "Supply Chain" });
    if (o) o.id = "r-sc-owner";
    if (s) { s.id = "r-sc-steward"; s.backupRoleId = "r-ops-steward"; }
  }
  for (const r of m.roles) {
    const p = PEOPLE[r.id];
    if (!p) continue;
    assignPerson(m, r.id, p[0]);
    r.capacity = p[1];
  }
  for (const b of m.bodies) b.members = m.roles.filter((r) => r.bodyId === b.id && r.holder).length;

  // ---- processes: the empty model starts without any, so the example brings the standard set
  if (!m.processes.length) m.processes = structuredClone(SEED_PROCESSES);

  // ---- RACI
  m.raci = {};
  for (const p of m.processes) {
    const row = RACI[p.id];
    m.raci[p.id] = {};
    for (const r of m.roles) m.raci[p.id]![r.id] = null;
    if (!row) continue;
    const set = (ids: string[], v: RaciValue) => ids.forEach((id) => { m.raci[p.id]![id] = v; });
    set(row.I, "I"); set(row.C, "C"); set(row.R, "R"); m.raci[p.id]![row.A] = "A";
  }

  // ---- decision rights
  m.decisionRights = [
    { id: "dr-def", decision: "Change the definition of a shared business term", ownerRoleId: "r-hodg", escalationRoleId: "r-cdo", threshold: "Any term used in board or customer reporting" },
    { id: "dr-cde", decision: "Certify a critical data element", ownerRoleId: "r-cdo", escalationRoleId: "r-cdo", threshold: "Every CDE, once a year" },
    { id: "dr-access", decision: "Grant access to Confidential or Restricted data", ownerRoleId: "r-infosec", escalationRoleId: "r-cdo", threshold: "Restricted data always; Confidential above 10 people" },
    { id: "dr-exception", decision: "Approve an exception to a data policy", ownerRoleId: "r-cdo", escalationRoleId: "r-cdo", threshold: "Exceptions longer than 90 days" },
    { id: "dr-ai", decision: "Approve a new AI data source or tool", ownerRoleId: "r-ai-lead", escalationRoleId: "r-dpo", threshold: "Any source containing personal data" },
    { id: "dr-retention", decision: "Approve disposal of data past retention", ownerRoleId: "r-dpo", escalationRoleId: "r-cdo", threshold: "Any dataset above 1 GB or holding personal data" },
  ];

  // ---- critical data elements
  const cde = (id: string, name: string, domain: ModelState["cdes"][number]["domain"], owner: string, steward: string, reports: string[], lineage: number, certified: boolean) =>
    ({ id, name, domain, ownerRoleId: owner, stewardRoleId: steward, regulatoryReports: reports, lineageCoverage: lineage, certified });
  m.cdes = [
    cde("cde-rev", "Net revenue", "Finance", "r-fin-owner", "r-fin-steward", ["Annual accounts", "VAT return"], 92, true),
    cde("cde-margin", "Product margin", "Finance", "r-fin-owner", "r-fin-steward", ["Annual accounts"], 84, true),
    cde("cde-price", "Unit list price", "Sales", "r-sales-owner", "r-sales-steward", ["Customer price list"], 88, true),
    cde("cde-cust-id", "Customer ID", "Sales", "r-sales-owner", "r-sales-steward", ["Customer master"], 90, true),
    cde("cde-stock", "Stock on hand", "Supply Chain", "r-sc-owner", "r-sc-steward", ["Inventory valuation"], 86, true),
    cde("cde-safety", "Safety stock level", "Supply Chain", "r-sc-owner", "r-sc-steward", [], 78, true),
    cde("cde-supplier", "Supplier ID", "Supply Chain", "r-sc-owner", "r-sc-steward", ["Supplier due diligence"], 81, true),
    cde("cde-leadtime", "Order lead time", "Operations", "r-ops-owner", "r-ops-steward", ["Delivery performance (OTIF)"], 80, true),
    cde("cde-employee", "Employee ID", "HR", "r-hr-owner", "r-hr-steward", ["Payroll report"], 85, true),
  ];

  // ---- systems and flows
  m.systems = [
    { id: "s-erp", name: "Dynamics 365 Finance", layer: "Source", tech: "Microsoft Dynamics 365", custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: day(-60), classification: "Restricted", kind: "erp", personalData: true, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes", suppliers: [{ name: "Microsoft", securityReviewedOn: day(-90) }] },
    { id: "s-crm", name: "Salesforce Sales Cloud", layer: "Source", tech: "Salesforce", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Confidential", kind: "crm", personalData: true, nis2Status: "out-of-scope" },
    { id: "s-wms", name: "Warehouse management", layer: "Source", tech: "Infor WMS", custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: day(-110), classification: "Internal", kind: "wms", personalData: false, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes", suppliers: [{ name: "Infor", securityReviewedOn: day(-120) }] },
    { id: "s-hr", name: "People platform", layer: "Source", tech: "Workday HCM", custodianRoleId: "r-infosec", recoveryTested: true, classification: "Restricted", kind: "saas", personalData: true, nis2Status: "out-of-scope" },
    { id: "s-etl", name: "Data pipelines", layer: "Integration", tech: "Azure Data Factory", custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: day(-75), classification: "Confidential", kind: "integration", personalData: true, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes", suppliers: [{ name: "Microsoft", securityReviewedOn: day(-90) }] },
    { id: "s-mdm", name: "Product and supplier master", layer: "Storage", tech: "Stibo STEP", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Internal", kind: "mdm", personalData: false, nis2Status: "out-of-scope" },
    { id: "s-dwh", name: "Nordvik data warehouse", layer: "Storage", tech: "Azure Synapse", custodianRoleId: "r-custodian", recoveryTested: true, lastRestoreTest: day(-45), classification: "Confidential", kind: "data-warehouse", personalData: true, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes", suppliers: [{ name: "Microsoft", securityReviewedOn: day(-90) }] },
    { id: "s-bi", name: "Management reporting", layer: "Consumption", tech: "Power BI", custodianRoleId: "r-custodian", recoveryTested: true, classification: "Confidential", kind: "bi", personalData: false, nis2Status: "out-of-scope" },
    { id: "s-files", name: "Supplier contract library", layer: "Storage", tech: "SharePoint Online", custodianRoleId: "r-infosec", recoveryTested: true, lastRestoreTest: day(-150), classification: "Confidential", kind: "file-store", personalData: true, nis2Status: "may-be-in-scope", nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes", suppliers: [{ name: "Microsoft", securityReviewedOn: day(-60) }] },
  ];
  m.flows = [
    { id: "f1", from: "s-erp", to: "s-etl", cdeIds: ["cde-rev", "cde-margin", "cde-price"], mode: "Automated", controlled: true },
    { id: "f2", from: "s-crm", to: "s-mdm", cdeIds: ["cde-cust-id"], mode: "Automated", controlled: true },
    { id: "f3", from: "s-wms", to: "s-etl", cdeIds: ["cde-stock", "cde-safety", "cde-leadtime"], mode: "Automated", controlled: true },
    { id: "f4", from: "s-hr", to: "s-etl", cdeIds: ["cde-employee"], mode: "Automated", controlled: true },
    { id: "f5", from: "s-mdm", to: "s-dwh", cdeIds: ["cde-supplier", "cde-cust-id"], mode: "Automated", controlled: true },
    { id: "f6", from: "s-etl", to: "s-dwh", cdeIds: ["cde-rev", "cde-margin", "cde-price", "cde-stock", "cde-safety", "cde-leadtime", "cde-employee"], mode: "Automated", controlled: true },
    { id: "f7", from: "s-dwh", to: "s-bi", cdeIds: ["cde-rev", "cde-margin", "cde-price", "cde-stock", "cde-safety", "cde-leadtime"], mode: "Automated", controlled: true },
  ];

  // ---- one minor security incident, handled: nothing to report, nothing open
  m.nis2Incidents = [
    { id: "inc-login-spike", title: "Failed-login spike on the warehouse system, blocked at the firewall", detectedOn: `${day(-25)}T14:30`, systemIds: ["s-wms"], significant: false, earlyWarningOn: "", notifiedOn: "", finalReportOn: "" },
  ];

  // ---- data contracts on every flow, retention schedule and certified reports
  m.retentionRules = [
    { id: "rr-accounting", recordClass: "Accounting records", basis: "Accounting law: 10 years", months: 120, trigger: "End of the financial year", action: "archive", systemIds: ["s-erp", "s-dwh", "s-etl"], processingActivityIds: ["pa-customers"], ownerRoleId: "r-fin-owner", legalHold: false, lastDisposal: day(-40) },
    { id: "rr-customers", recordClass: "Customer contacts", basis: "Contract; removed once the relationship ends", months: 36, trigger: "End of the customer contract", action: "delete", systemIds: ["s-crm"], processingActivityIds: ["pa-customers"], ownerRoleId: "r-sales-owner", legalHold: false, lastDisposal: day(-25) },
    { id: "rr-hr", recordClass: "Employee files and payroll", basis: "Employment and tax law", months: 60, trigger: "End of employment", action: "delete", systemIds: ["s-hr"], processingActivityIds: ["pa-employees"], ownerRoleId: "r-hr-owner", legalHold: false, lastDisposal: day(-60) },
    { id: "rr-contracts", recordClass: "Supplier contracts", basis: "Limitation period for claims", months: 120, trigger: "End of the contract", action: "archive", systemIds: ["s-files"], processingActivityIds: ["pa-suppliers"], ownerRoleId: "r-sc-owner", legalHold: false, lastDisposal: day(-90) },
  ];
  m.documents = [
    { id: "doc-policy", title: "Data governance policy", kind: "policy", version: "1.2", ownerRoleId: "r-hodg", approverRoleId: "r-cdo", status: "approved", approvedOn: day(-120), reviewDue: day(245), location: "Intranet / Data office", summary: "Ownership, decisions and the minimum controls for every domain." },
    { id: "doc-dq-std", title: "Data quality standard", kind: "standard", version: "1.1", ownerRoleId: "r-hodg", approverRoleId: "r-cdo", status: "approved", approvedOn: day(-90), reviewDue: day(275), location: "Intranet / Data office", summary: "Dimensions, levels and issue closure times." },
    { id: "doc-privacy-std", title: "Personal data handling standard", kind: "standard", version: "2.0", ownerRoleId: "r-dpo", approverRoleId: "r-cdo", status: "approved", approvedOn: day(-60), reviewDue: day(305), location: "Intranet / Privacy", summary: "Lawful basis, retention and access to personal data." },
    { id: "doc-issue-proc", title: "Data issue procedure", kind: "procedure", version: "1.0", ownerRoleId: "r-hodg", approverRoleId: "r-cdo", status: "approved", approvedOn: day(-45), reviewDue: day(320), location: "Intranet / Data office", summary: "From logging to closure, with owners and time limits." },
  ];
  const reportNames = [...new Set(m.cdes.flatMap((c) => c.regulatoryReports))];
  m.reports = reportNames.map((name, i) => ({ id: `rp-${i + 1}`, name, systemId: "s-bi", ownerRoleId: m.cdes.find((c) => c.regulatoryReports.includes(name))!.ownerRoleId, audience: "management" as const, cdeIds: m.cdes.filter((c) => c.regulatoryReports.includes(name)).map((c) => c.id), status: "certified" as const, certifiedOn: day(-30), recertifyDue: day(335) }));

  // ---- master data, code lists and processing records, all owned and complete
  m.masterEntities = [
    { id: "me-customer", name: "Customer", domain: "Sales", systemOfRecordId: "s-crm", hubSystemId: "s-mdm", consumerSystemIds: ["s-erp", "s-dwh", "s-bi"], ownerRoleId: "r-sales-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-cust-id"],
      matchRule: "Same organisation number; otherwise same name and postcode", survivorship: "CRM wins for contacts; ERP wins for credit limit and payment terms", records: 6200, duplicatePct: 0.3, duplicateTolerancePct: 0.5, attributes: [{ name: "Organisation number", rule: "source-priority", winnerSystemId: "s-crm", required: true }, { name: "Legal name", rule: "source-priority", winnerSystemId: "s-crm", required: true }, { name: "Contact person", rule: "most-recent", winnerSystemId: null, required: false }, { name: "Credit limit", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Payment terms", rule: "source-priority", winnerSystemId: "s-erp", required: true }], completePct: 99.1, stewardQueue: 6 },
    { id: "me-supplier", name: "Supplier", domain: "Supply Chain", systemOfRecordId: "s-mdm", hubSystemId: "s-mdm", consumerSystemIds: ["s-erp", "s-dwh"], ownerRoleId: "r-sc-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-supplier"],
      matchRule: "Same VAT number, or same IBAN", survivorship: "Master hub wins for name and address; ERP wins for payment account details", records: 940, duplicatePct: 0.4, duplicateTolerancePct: 0.5, attributes: [{ name: "VAT number", rule: "source-priority", winnerSystemId: "s-mdm", required: true }, { name: "Name and address", rule: "source-priority", winnerSystemId: "s-mdm", required: true }, { name: "IBAN", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Contract end date", rule: "source-priority", winnerSystemId: "s-files", required: true }], completePct: 98.7, stewardQueue: 3 },
    { id: "me-material", name: "Material / SKU", domain: "Supply Chain", systemOfRecordId: "s-mdm", hubSystemId: "s-mdm", consumerSystemIds: ["s-erp", "s-wms", "s-dwh"], ownerRoleId: "r-sc-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-stock", "cde-safety"],
      matchRule: "Same manufacturer part number and unit of measure", survivorship: "Master hub wins for descriptions and units; ERP wins for standard cost", records: 18300, duplicatePct: 0.2, duplicateTolerancePct: 0.5, attributes: [{ name: "Description", rule: "source-priority", winnerSystemId: "s-mdm", required: true }, { name: "Unit of measure", rule: "source-priority", winnerSystemId: "s-mdm", required: true }, { name: "Standard cost", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Storage location", rule: "most-recent", winnerSystemId: null, required: false }], completePct: 99.4, stewardQueue: 11 },
  ];
  m.codeLists = [
    { id: "cl-currency", name: "Currencies", standard: "ISO 4217", ownerRoleId: "r-fin-owner", systemId: "s-erp", values: 12, cdeIds: ["cde-rev", "cde-price"], changeProcess: "Finance Data Owner approves new currencies", lastReviewed: day(-30), reviewDue: day(335) },
    { id: "cl-uom", name: "Units of measure", standard: "UN/ECE Recommendation 20", ownerRoleId: "r-ops-owner", systemId: "s-mdm", values: 31, cdeIds: ["cde-leadtime", "cde-stock"], changeProcess: "Request to the Operations Data Owner; steward maps local units", lastReviewed: day(-45), reviewDue: day(320) },
    { id: "cl-country", name: "Countries", standard: "ISO 3166-1 alpha-2", ownerRoleId: "r-sales-owner", systemId: "s-mdm", values: 249, cdeIds: ["cde-cust-id"], changeProcess: "Follows ISO 3166 updates", lastReviewed: day(-60), reviewDue: day(305) },
  ];
  m.processingActivities = [
    { id: "pa-customers", specialCategories: "", art9Condition: "", transferSafeguard: "not-set", controllerContact: "Nordvik Components, privacy@nordvik.example", dpoContact: "Data protection officer, dpo@nordvik.example", role: "controller", name: "Customer accounts and orders", purpose: "Run customer accounts, deliver orders and invoice", lawfulBasis: "contract", dataSubjects: "Contact persons at business customers", dataCategories: "Name, work email, phone, delivery address",
      recipients: "Carriers, auditors", transfers: "None", retention: "Contract term plus 10 years for accounting records", security: "Role-based access, encryption at rest, quarterly access review", systemIds: ["s-crm", "s-erp", "s-etl", "s-dwh"], ownerRoleId: "r-sales-owner", dpia: "not-needed" },
    { id: "pa-employees", transferSafeguard: "not-set", controllerContact: "Nordvik Components, privacy@nordvik.example", dpoContact: "Data protection officer, dpo@nordvik.example", role: "controller", name: "Employee administration and payroll", purpose: "Employ staff, pay salaries and meet employer duties", lawfulBasis: "legal-obligation", dataSubjects: "Employees", dataCategories: "Identity, contract, salary, payment account details, absence", specialCategories: "Health data in sick-leave notes", art9Condition: "Art. 9(2)(b): obligations under employment and social security law",
      recipients: "Payroll provider, tax authority, pension fund", transfers: "None", retention: "Employment plus 5 years; payroll records as required by law", security: "Restricted access, encryption, logging of all reads", systemIds: ["s-hr", "s-etl", "s-dwh"], ownerRoleId: "r-hr-owner", dpia: "done" },
    { id: "pa-suppliers", specialCategories: "", art9Condition: "", transferSafeguard: "not-set", controllerContact: "Nordvik Components, privacy@nordvik.example", dpoContact: "Data protection officer, dpo@nordvik.example", role: "controller", name: "Supplier contracts", purpose: "Qualify suppliers and manage contracts", lawfulBasis: "contract", dataSubjects: "Contact persons at suppliers", dataCategories: "Name, work email, phone",
      recipients: "Auditors", transfers: "None", retention: "Contract term plus 10 years", security: "Library access limited to procurement and legal", systemIds: ["s-files", "s-erp"], ownerRoleId: "r-sc-owner", dpia: "not-needed" },
  ];

  // ---- glossary
  const term = (id: string, name: string, definition: string, domain: ModelState["terms"][number]["domain"], status: ModelState["terms"][number]["status"], owner: string, steward: string, cdeIds: string[], synonyms: string[], classification: ModelState["terms"][number]["classification"], dueIn: number) => ({
    id, name, definition, domain, status, ownerRoleId: owner, stewardRoleId: steward, cdeIds, synonyms, classification,
    updated: day(-30), reviewDue: day(dueIn), history: [{ at: day(-30), status, note: status === "Approved" ? "Approved by the data owner." : "Entered for review." }],
  });
  m.terms = [
    term("t-rev", "Net revenue", "Invoiced sales excluding VAT, after returns, rebates and credit notes, recognised in the month of delivery.", "Finance", "Approved", "r-fin-owner", "r-fin-steward", ["cde-rev"], ["Net sales"], "Confidential", 300),
    term("t-margin", "Product margin", "Net revenue of a product minus its standard cost of goods sold, shown as a percentage of net revenue.", "Finance", "Approved", "r-fin-owner", "r-fin-steward", ["cde-margin"], ["Gross margin"], "Confidential", 280),
    term("t-price", "Unit list price", "The price per sales unit in the current customer price list before any customer-specific discount.", "Sales", "Approved", "r-sales-owner", "r-sales-steward", ["cde-price"], ["List price"], "Internal", 240),
    term("t-customer", "Customer", "A legal entity that has placed at least one order in the last 24 months and has a record in the customer master.", "Sales", "Approved", "r-sales-owner", "r-sales-steward", ["cde-cust-id"], ["Account"], "Internal", 260),
    term("t-stock", "Stock on hand", "Physical units in our own warehouses that are not reserved, blocked or in quality hold, counted at the end of the day.", "Supply Chain", "Approved", "r-sc-owner", "r-sc-steward", ["cde-stock"], ["Available stock"], "Internal", 220),
    term("t-safety", "Safety stock", "The minimum quantity kept to cover demand during the replenishment lead time, set per item and warehouse.", "Supply Chain", "Approved", "r-sc-owner", "r-sc-steward", ["cde-safety"], ["Buffer stock"], "Internal", 250),
    term("t-supplier", "Active supplier", "A supplier with an approved onboarding record and at least one purchase order in the last 12 months.", "Supply Chain", "Approved", "r-sc-owner", "r-sc-steward", ["cde-supplier"], ["Vendor"], "Internal", 270),
    term("t-leadtime", "Order lead time", "Calendar days from order confirmation to goods delivered at the customer's dock.", "Operations", "Approved", "r-ops-owner", "r-ops-steward", ["cde-leadtime"], ["Delivery time"], "Internal", 200),
    term("t-otif", "On time, in full (OTIF)", "Share of order lines delivered on the confirmed date and in the confirmed quantity.", "Operations", "Approved", "r-ops-owner", "r-ops-steward", ["cde-leadtime"], ["On-time delivery"], "Internal", 210),
    term("t-employee", "Employee", "A person with an active employment contract at Nordvik, including fixed-term contracts; contractors are excluded.", "HR", "Approved", "r-hr-owner", "r-hr-steward", ["cde-employee"], ["Staff member"], "Restricted", 320),
    term("t-backorder", "Backorder", "An order line confirmed to the customer that cannot be shipped from stock on the confirmed date.", "Operations", "Approved", "r-ops-owner", "r-ops-steward", [], ["Open back order"], "Internal", 90),
    term("t-rma", "Return (RMA)", "Goods sent back by a customer under a return authorisation, with a reason code and a credit decision.", "Sales", "Approved", "r-sales-owner", "r-sales-steward", [], ["Return merchandise authorisation"], "Internal", 60),
  ];

  // ---- data quality rules: business rules (owner, bands, CDE links) and the technical rules that implement them
  const link = (cdeId: string, tolerance: number, extra: { target?: number; acceptable?: number } = {}) => ({ cdeId, tolerance, ...extra });
  const biz = (id: string, name: string, dimension: DQRule["dimension"], check: string, minimum: number, passRate: number, links: DQRuleLink[], remediation: string, ownerRoleId: string, agreed?: { target: number; acceptable: number }): DQRule => {
    const b = { ...bandsFromMinimum(minimum), ...agreed };
    return { id, kind: "business", name, dimension, check, threshold: minimum, target: b.target, acceptable: b.acceptable, passRate, links, remediation, ownerRoleId };
  };
  const tech = (id: string, implementsRuleId: string, name: string, systemId: string, field: string, expression: string, passRate: number, technicalOwnerRoleId: string, remediation: string) => ({ id, implementsRuleId, name, systemId, field, expression, passRate, technicalOwnerRoleId, remediation });
  const business: DQRule[] = [
    biz("q-rev-complete", "Invoice lines carry a net amount", "Completeness", "Every posted invoice line has a net amount and a currency.", 99.5, 99.8, [link("cde-rev", 99.5, { target: 100, acceptable: 99.8 })], "Return the invoice to billing and block posting until the amount is filled.", "r-fin-owner"),
    biz("q-price-valid", "List price is positive and in range", "Validity", "Unit list price is above zero and within 50% of the previous version.", 99, 99.4, [link("cde-price", 99)], "Hold the price list release and ask the price owner to confirm the outlier.", "r-sales-owner", { target: 99.8, acceptable: 99.2 }),
    biz("q-cust-unique", "One customer record per legal entity", "Uniqueness", "No two active customer records share the same VAT number.", 98, 98.6, [link("cde-cust-id", 98)], "Merge duplicates in the master and move the open orders to the surviving record.", "r-sales-owner"),
    biz("q-stock-accuracy", "Stock matches the cycle count", "Accuracy", "System stock equals counted stock within 2% for A items.", 97, 97.9, [link("cde-stock", 97), link("cde-safety", 97)], "Recount the location and post the adjustment with a reason code.", "r-ops-owner", { target: 98.5, acceptable: 97.5 }),
    biz("q-stock-fresh", "Warehouse feed arrives before 06:00", "Timeliness", "The stock snapshot is loaded into the warehouse before 06:00 on working days.", 98, 98.3, [link("cde-stock", 98)], "Restart the nightly load and notify planners if it is late.", "r-ops-owner", { target: 99, acceptable: 98.2 }),
    biz("q-supplier-valid", "Supplier ID exists in the master", "Integrity", "Every purchase order references a supplier in the product and supplier master.", 100, 100, [link("cde-supplier", 100)], "Create the supplier through onboarding before the order is released.", "r-sc-owner"),
    biz("q-leadtime-reason", "Delivery dates are plausible", "Reasonableness", "Order lead time is between 0 and 60 days.", 99, 99.1, [link("cde-leadtime", 99)], "Correct the confirmed date with the order desk and note the cause.", "r-ops-owner", { target: 99.5, acceptable: 99 }),
    biz("q-margin-range", "Product margin is plausible", "Reasonableness", "Product margin is between -5% and 80% for every active item.", 99, 99.3, [link("cde-margin", 99)], "Finance checks the standard cost of the item and corrects it before the next close.", "r-fin-owner", { target: 99.5, acceptable: 99.2 }),
    biz("q-employee-consistent", "People platform and payroll agree", "Consistency", "Employee ID and cost centre match between the people platform and payroll.", 99.5, 99.9, [link("cde-employee", 99.5)], "HR corrects the record; payroll re-runs the affected employee.", "r-hr-owner"),
  ];
  const technical = [
    tech("qt-erp-net-amount", "q-rev-complete", "Invoice line net amount not null", "s-erp", "CustInvoiceTrans.LineAmount", "CustInvoiceTrans.LineAmount IS NOT NULL AND CurrencyCode IS NOT NULL", 99.8, "r-custodian", "Block posting of invoice lines without an amount."),
    tech("qt-dwh-net-amount", "q-rev-complete", "Warehouse revenue amount not null", "s-dwh", "fact_invoice_line.net_amount", "fact_invoice_line.net_amount IS NOT NULL", 99.9, "r-custodian", "Reject rows without an amount in the nightly load."),
    tech("qt-erp-price-range", "q-price-valid", "List price above zero and within 50%", "s-erp", "PriceDiscTable.Amount", "Amount > 0 AND ABS(Amount / prev_amount - 1) <= 0.5", 99.4, "r-custodian", "Hold the price journal and send outliers to the price owner."),
    tech("qt-crm-vat-unique", "q-cust-unique", "One active account per VAT number", "s-crm", "Account.VAT_Number__c", "COUNT(*) = 1 per VAT_Number__c WHERE IsActive", 98.6, "r-custodian", "Run the duplicate job and merge in the master."),
    tech("qt-wms-cycle-count", "q-stock-accuracy", "System stock within 2% of the count", "s-wms", "inventory_balance.on_hand_qty", "ABS(on_hand_qty - counted_qty) <= 0.02 * counted_qty for A items", 97.9, "r-custodian", "Recount the location and post the adjustment."),
    tech("qt-etl-stock-load", "q-stock-fresh", "Stock snapshot loaded before 06:00", "s-etl", "pipeline_run.end_time", "pipeline_run.end_time < 06:00 on working days", 98.3, "r-custodian", "Restart the pipeline and alert the planners."),
    tech("qt-mdm-supplier", "q-supplier-valid", "Purchase order supplier in the master", "s-erp", "PurchTable.OrderAccount", "OrderAccount IN (SELECT supplier_id FROM mdm_supplier)", 100, "r-custodian", "Create the supplier in onboarding before release."),
    tech("qt-erp-leadtime", "q-leadtime-reason", "Lead time between 0 and 60 days", "s-erp", "SalesLine.ConfirmedDlv", "DATEDIFF(day, CreatedDate, ConfirmedDlv) BETWEEN 0 AND 60", 99.1, "r-custodian", "Correct the confirmed date with the order desk."),
    tech("qt-dwh-margin", "q-margin-range", "Margin between -5% and 80%", "s-dwh", "dim_product.margin_pct", "margin_pct BETWEEN -5 AND 80 for active items", 99.3, "r-custodian", "Finance corrects the standard cost."),
    tech("qt-hr-payroll-match", "q-employee-consistent", "Employee and cost centre match payroll", "s-hr", "Worker.Cost_Center", "Worker.Employee_ID, Cost_Center = payroll.employee_id, cost_centre", 99.9, "r-infosec", "HR corrects the worker record."),
  ];
  m.dqRules = [
    ...business,
    ...technical.map((t): DQRule => {
      const b = business.find((x) => x.id === t.implementsRuleId)!;
      return { ...t, kind: "technical", dimension: b.dimension, check: `Implements "${b.name}".`, threshold: b.threshold, target: b.target, acceptable: b.acceptable, links: [] };
    }),
  ];
  const issue = (i: Pick<DQIssue, "id" | "title" | "cdeId" | "report" | "severity" | "stage" | "ownerRoleId" | "rootCause" | "rootCauseKind" | "remediation" | "ruleIds"> & { opened: number; sla: number }): DQIssue => ({
    id: i.id, title: i.title, cdeId: i.cdeId, report: i.report, severity: i.severity, stage: i.stage, ownerRoleId: i.ownerRoleId,
    opened: day(i.opened), slaDue: day(i.sla), rootCause: i.rootCause, remediation: i.remediation,
    ...(i.rootCauseKind ? { rootCauseKind: i.rootCauseKind } : {}), ...(i.ruleIds ? { ruleIds: i.ruleIds } : {}),
    history: [
      { at: day(i.opened), stage: "Logged", note: "Logged by the data steward." },
      ...(i.stage !== "Logged" ? [{ at: day(i.opened + 1), stage: i.stage, note: "Moved forward after triage." }] : []),
    ],
  });
  m.dqIssues = [
    issue({ id: "i-1", title: "Duplicate customers after the Nordic acquisition", cdeId: "cde-cust-id", report: "Customer master", severity: "high", stage: "Remediation", ownerRoleId: "r-sales-owner", opened: -20, sla: 10, rootCause: "Two CRMs were merged without a match rule on VAT number.", rootCauseKind: "process", remediation: "Run the match and merge job, then add the VAT check to onboarding.", ruleIds: ["q-cust-unique"] }),
    issue({ id: "i-2", title: "Stock differs from the cycle count in Gothenburg", cdeId: "cde-stock", report: "Inventory valuation", severity: "medium", stage: "Validation", ownerRoleId: "r-sc-owner", opened: -35, sla: 5, rootCause: "Goods receipts were posted twice when the scanner lost connection.", rootCauseKind: "source", remediation: "Add a duplicate check on goods receipts and recount the affected bins.", ruleIds: ["q-stock-accuracy"] }),
    issue({ id: "i-3", title: "Two definitions of on-time delivery in the weekly report", cdeId: "cde-leadtime", report: "Delivery performance (OTIF)", severity: "medium", stage: "Assigned", ownerRoleId: "r-ops-owner", opened: -9, sla: 21, rootCause: "Operations counts the promised date, Sales counts the requested date.", rootCauseKind: "definition", remediation: "Approve one OTIF definition in the glossary and rebuild the report.", ruleIds: ["q-leadtime-reason"] }),
    issue({ id: "i-4", title: "Missing currency on intercompany invoices", cdeId: "cde-rev", report: "Annual accounts", severity: "low", stage: "Closed", ownerRoleId: "r-fin-owner", opened: -60, sla: -40, rootCause: "The interface mapped currency only for external customers.", rootCauseKind: "interface", remediation: "Mapping corrected and 212 historic lines repaired.", ruleIds: ["q-rev-complete"] }),
  ];
  // Cost of failure on the open issues: small, because Nordvik catches problems early.
  const costs: Record<string, [number, CostDriver]> = { "i-1": [2400, "manual effort"], "i-2": [3800, "write-offs"], "i-3": [1200, "manual effort"] };
  for (const i of m.dqIssues) { const c = costs[i.id]; if (c) { i.costPerMonth = c[0]; i.costDriver = c[1]; } }

  // ---- workflows (the scenario processes are covered)
  const step = (id: string, name: string, roleId: string, sla: number, esc?: string, after?: number) => ({ id, name, roleId, slaHours: sla, ...(esc ? { escalationRoleId: esc, escalateAfterHours: after ?? sla * 2 } : {}) });
  m.workflows = [
    { id: "w-glossary", processId: "p-glossary", name: "Approve a glossary term", steps: [step("w1-1", "Draft the definition", "r-fin-steward", 24, "r-hodg"), step("w1-2", "Owner reviews", "r-fin-owner", 24, "r-hodg"), step("w1-3", "Publish in the glossary", "r-hodg", 8, "r-cdo")] },
    { id: "w-dq", processId: "p-dq", name: "Resolve a data quality issue", steps: [step("w2-1", "Triage and assign", "r-ops-steward", 8, "r-ops-owner"), step("w2-2", "Find root cause and fix", "r-ops-steward", 24, "r-hodg", 36), step("w2-3", "Validate the fix", "r-ops-steward", 8, "r-hodg")] },
    { id: "w-cert", processId: "p-cde-cert", name: "Certify a critical data element", steps: [step("w3-1", "Collect lineage and rule results", "r-fin-steward", 24, "r-hodg"), step("w3-2", "Data governance lead checks", "r-hodg", 24, "r-cdo"), step("w3-3", "Chief Data Officer certifies", "r-cdo", 16, "r-hodg")] },
    { id: "w-lineage", processId: "p-lineage", name: "Attest lineage", steps: [step("w4-1", "Custodian exports technical lineage", "r-custodian", 16, "r-infosec"), step("w4-2", "Steward confirms business meaning", "r-sc-steward", 24, "r-sc-owner"), step("w4-3", "Lead attests", "r-hodg", 8, "r-cdo")] },
    { id: "w-onboard", processId: "p-onboard", name: "Onboard a new data source", steps: [step("w5-1", "Register source and owner", "r-sc-steward", 24, "r-sc-owner"), step("w5-2", "Security and privacy check", "r-infosec", 40, "r-dpo"), step("w5-3", "Custodian connects the source", "r-custodian", 48, "r-hodg")] },
  ];

  // ---- controls and measures, each tied to a mission
  m.controls = [
    { id: "c-1", name: "Quarterly attestation of critical data owners", type: "detective", frequency: "Quarterly", ownerRoleId: "r-hodg", linkedProcessId: "p-cde-cert", missionId: "decide" },
    { id: "c-2", name: "Policy exception register review", type: "detective", frequency: "Monthly", ownerRoleId: "r-cdo", linkedProcessId: "p-policy", missionId: "decide" },
    { id: "c-3", name: "Block posting when mandatory CDE fields are empty", type: "preventive", frequency: "Continuous", ownerRoleId: "r-custodian", linkedProcessId: "p-dq", missionId: "trust" },
    { id: "c-4", name: "Reconciliation of ERP to warehouse totals", type: "detective", frequency: "Daily", ownerRoleId: "r-fin-owner", linkedProcessId: "p-report-cert", missionId: "trust" },
    { id: "c-5", name: "Glossary change approval", type: "preventive", frequency: "Per change", ownerRoleId: "r-hodg", linkedProcessId: "p-glossary", missionId: "know" },
    { id: "c-6", name: "Access recertification for Restricted systems", type: "detective", frequency: "Quarterly", ownerRoleId: "r-infosec", linkedProcessId: "p-access", missionId: "protect" },
    { id: "c-7", name: "Privacy check before an AI source is approved", type: "preventive", frequency: "Per dataset", ownerRoleId: "r-dpo", linkedProcessId: "p-ai-data", missionId: "protect" },
    { id: "c-8", name: "Restore test of the data warehouse", type: "corrective", frequency: "Semi-annual", ownerRoleId: "r-custodian", linkedProcessId: "p-retention", missionId: "estate" },
  ];
  m.controls.forEach((c, k) => { c.lastTested = day(c.frequency === "Daily" ? -1 : c.frequency === "Weekly" ? -3 : -(5 + k * 2)); c.testResult = "effective"; });
  m.kpis = [
    { id: "k-owned", name: "Critical data with a named owner", formula: "CDEs with owner / total CDEs", target: 100, current: 100, unit: "%", direction: "higher", metric: "cde_owned", missionId: "decide", history: [60, 75, 85, 92, 100, 100] },
    { id: "k-cert", name: "Critical data certified", formula: "Certified CDEs / total CDEs", target: 90, current: 100, unit: "%", direction: "higher", metric: "cde_certified", missionId: "trust", history: [20, 35, 50, 67, 89, 100] },
    { id: "k-crit", name: "Open critical data issues", formula: "Open issues with critical severity", target: 0, current: 0, unit: "issues", direction: "lower", metric: "open_critical_dq", missionId: "trust", history: [4, 3, 2, 1, 0, 0] },
    { id: "k-terms", name: "Approved glossary terms", formula: "Terms in Approved status", target: 12, current: 12, unit: "terms", direction: "higher", metric: "terms_approved", missionId: "know", history: [2, 4, 6, 8, 10, 12] },
    { id: "k-lineage", name: "Lineage coverage of critical data", formula: "Average lineage coverage of all critical data elements", target: 85, current: 88, unit: "%", direction: "higher", metric: "lineage", missionId: "know", history: [50, 60, 70, 78, 84, 88] },
    { id: "k-ai", name: "AI sources with a usage rule", formula: "Rules with permission and owner / sources", target: 100, current: 100, unit: "%", direction: "higher", metric: "ai_rules_covered", missionId: "protect", history: [0, 30, 60, 80, 100, 100] },
    { id: "k-flows", name: "Data flows with a reconciliation control", formula: "Controlled flows / documented flows", target: 100, current: 100, unit: "%", direction: "higher", metric: "flows_controlled", missionId: "estate", history: [30, 45, 60, 80, 90, 100] },
    { id: "k-artefacts", name: "Governance outputs approved", formula: "Approved outputs / all outputs", target: 90, current: 90, unit: "%", direction: "higher", metric: "artefacts_approved", missionId: "stick", history: [10, 25, 45, 65, 80, 90] },
  ];

  // ---- AI usage rules
  m.aiTools = [
    { id: "tool-copilot", name: "Microsoft 365 Copilot (Nordvik tenant)", dpa: "signed", training: "no", retention: "Kept in the Nordvik tenant" },
    { id: "tool-notebooks", name: "Analytics notebooks", dpa: "signed", training: "no", retention: "Runs inside our cloud account" },
    { id: "tool-vision", name: "Visual inspection model", dpa: "signed", training: "no", retention: "Images kept 90 days on site" },
  ];
  m.aiRules = [
    { id: "air-mail", source: "Sales and support mailboxes", systemId: null, cdeIds: ["cde-cust-id"], ownerRoleId: "r-sales-owner", sensitivity: "Personal data", permission: "Internal AI tools only", tools: "Microsoft 365 Copilot (Nordvik tenant)", toolIds: ["tool-copilot"], purpose: "support", aiActRisk: "limited", actRole: "deployer", conditions: "Summaries and draft replies only; a person reads every reply before it is sent. HR and legal mailboxes are excluded.", notes: "", logged: true, reviewed: day(-40) },
    { id: "air-crm", source: "CRM customer records", systemId: "s-crm", cdeIds: ["cde-cust-id"], ownerRoleId: "r-sales-owner", sensitivity: "Personal data", permission: "Allowed if anonymised", tools: "Analytics notebooks", toolIds: ["tool-notebooks"], purpose: "forecasting", aiActRisk: "minimal", actRole: "deployer", conditions: "Names, emails and phone numbers are removed first; results are reported by segment, never by person.", notes: "", logged: true, reviewed: day(-75) },
    { id: "air-erp", source: "Orders and invoices", systemId: "s-erp", cdeIds: ["cde-rev", "cde-price"], ownerRoleId: "r-fin-owner", sensitivity: "Confidential", permission: "Internal AI tools only", tools: "Microsoft 365 Copilot (Nordvik tenant), Analytics notebooks", toolIds: ["tool-copilot", "tool-notebooks"], purpose: "forecasting", aiActRisk: "minimal", actRole: "deployer", conditions: "Order lines and totals only; customer contact details are removed before use.", notes: "", logged: true, reviewed: day(-60) },
    { id: "air-wms", source: "Warehouse and inspection images", systemId: "s-wms", cdeIds: ["cde-stock", "cde-safety"], ownerRoleId: "r-ops-owner", sensitivity: "Internal", permission: "Allowed", tools: "Visual inspection model", toolIds: ["tool-vision"], purpose: "quality-check", aiActRisk: "minimal", actRole: "both", conditions: "Images of goods only; no images that show people. Results are checked by the shift lead.", notes: "", logged: true, reviewed: day(-30) },
    { id: "air-contracts", source: "Supplier contracts", systemId: "s-files", cdeIds: ["cde-supplier", "cde-leadtime"], ownerRoleId: "r-sc-owner", sensitivity: "Confidential", permission: "Internal AI tools only", tools: "Microsoft 365 Copilot (Nordvik tenant)", toolIds: ["tool-copilot"], purpose: "drafting", aiActRisk: "minimal", actRole: "deployer", conditions: "No contract text in public tools. Price clauses stay out of prompts.", notes: "", logged: true, reviewed: day(-50) },
    { id: "air-hr", source: "Employee records", systemId: "s-hr", cdeIds: ["cde-employee"], ownerRoleId: "r-hr-owner", sensitivity: "Personal data", permission: "Not allowed", tools: "", toolIds: [], purpose: "other", aiActRisk: "high-risk", actRole: "deployer", conditions: "Closed to AI tools. Employment decisions are not supported by AI until the DPO and works council agree a use.", notes: "", logged: true, reviewed: day(-20) },
  ];
  m.aiDatasets = [
    { id: "ds-vision", name: "Visual inspection training images", system: "Visual inspection model", ownerRoleId: "r-ai-lead", protectedAttribute: "Production line", privilegedRate: 0.94, unprivilegedRate: 0.92, rows: 48200, documented: true },
    { id: "ds-forecast", name: "Demand forecast history", system: "Analytics notebooks", ownerRoleId: "r-ai-lead", protectedAttribute: "Customer region", privilegedRate: 0.81, unprivilegedRate: 0.79, rows: 126000, documented: true },
  ];
  m.ethicsReviews = [
    { id: "e-1", title: "Customer demand forecast for key accounts", purpose: "Plan stock for the 20 largest customers using order history.", risks: "Smaller customers could get lower stock priority if the forecast is trusted blindly.", harmTypes: ["unfair-outcome"], mitigations: "Planners review the forecast monthly; a minimum service level applies to every customer.", ownerRoleId: "r-ai-lead", status: "Approved", updated: day(-25) },
    { id: "e-2", title: "Supplier risk scoring", purpose: "Score suppliers on delivery performance and a purchased risk list before award decisions.", risks: "Suppliers could be excluded on data they cannot see or correct.", harmTypes: ["unfair-outcome", "confidentiality"], mitigations: "Suppliers can ask for their score; awards are never decided by the score alone.", ownerRoleId: "r-sc-owner", status: "In review", updated: day(-8) },
  ];

  // ---- change and adoption
  m.commsPlan = [
    { id: "cm-1", audience: "Executive team", message: "Why governance matters and what each executive owns.", channel: "Quarterly steering committee", channelKind: "Briefing", ownerRoleId: "r-cdo", cadence: "Quarterly", status: "Active" },
    { id: "cm-2", audience: "Data owners and stewards", message: "New definitions, open issues and decisions needed.", channel: "Monthly data owners' meeting", channelKind: "Team meeting", ownerRoleId: "r-hodg", cadence: "Monthly", status: "Active" },
    { id: "cm-3", audience: "All employees", message: "Where to find the glossary and how to report a data problem.", channel: "Intranet news page", channelKind: "Intranet", ownerRoleId: "r-hodg", cadence: "Once", status: "Done" },
    { id: "cm-4", audience: "Plant and warehouse leads", message: "How scanning and cycle counts feed stock accuracy.", channel: "Site workshop", channelKind: "Workshop", ownerRoleId: "r-ops-owner", cadence: "Quarterly", status: "Planned" },
    { id: "cm-5", audience: "Everyone using AI tools", message: "What data may go into AI tools and what may not.", channel: "Town hall", channelKind: "Town hall", ownerRoleId: "r-ai-lead", cadence: "Once", status: "Done" },
  ];
  m.adoption = { awareness: 4, desire: 4, knowledge: 3, ability: 3, reinforcement: 3 };

  // ---- full diagnostic: every situation answered with a note and a confidence
  m.diagnosticMode = "full";
  m.questions.forEach((q, i) => {
    m.answers[q.id] = 3 + (i % 2);
    m.diagnosticNotes[q.id] = "Agreed at the Nordvik data office workshop; evidence is in the programme folder.";
    m.diagnosticConfidence[q.id] = i % 3 === 0 ? "high" : "medium";
  });
  for (const k of Object.keys(m.targets)) m.targets[k] = 4;

  // ---- manual practice measures (the live ones compute themselves)
  m.areaMetricValues = {};
  for (const def of PRACTICE_METRICS) if (liveMetricValue(m, def) === null) m.areaMetricValues[def.id] = def.direction === "higher" ? def.target : Math.min(def.target, 1);

  // ---- mission items: tick everything, link evidence, approve by a second person
  m.delivery = {};
  m.activityStatus = {};
  m.artefacts = {};
  const pickEvidence = (id: string, i: number, kinds: string[]) => {
    for (const k of kinds) {
      if (k === "url" || k === "note") continue;
      const opts = recordOptions(m, k as never);
      if (opts.length) { const o = opts[(id.length + i) % opts.length]!; return { kind: k as never, ref: o.id }; }
    }
    return null;
  };
  let n = 0;
  for (const g of Object.values(ITEM_GUIDES)) {
    deliverFully(m, g.id);
    g.deliverables.forEach((d, i) => {
      const rec = pickEvidence(g.id, i, d.kinds);
      const note = NOTES[(n + i) % NOTES.length]!.replace("%D", day(-((n * 3 + i) % 60) - 5));
      const link = rec && (n + i) % 3 !== 0 ? rec : { kind: "note" as const, ref: note };
      if (validateEvidence(m, link) === null) setEvidence(m, g.id, i, link);
    });
    n++;
  }
  const awaiting = new Set(["dq-a6", PRACTICE_ACTIVITIES[PRACTICE_ACTIVITIES.length - 1]!.id]);
  const approve = (id: string, idx: number) => {
    const opts = reviewerOptions(m, id);
    const rv = opts[idx % opts.length];
    if (rv && !awaiting.has(id)) approveItem(m, id, rv.id, "Checked the evidence against the done-when points.");
  };
  PRACTICE_ACTIVITIES.forEach((a, idx) => { requestActivityStatus(m, a.id, "done"); approve(a.id, idx); });
  let idx = 0;
  for (const area of KNOWLEDGE_AREAS) for (const art of area.artefacts) { requestArtefactStatus(m, art.id, "Approved"); approve(art.id, idx++); }
  // ---- data contracts on every flow, checking the business rules on the CDEs it carries
  const rulesFor = (cdeIds: string[]) => m.dqRules.filter((r) => r.kind !== "technical" && r.links.some((l) => cdeIds.includes(l.cdeId))).map((r) => r.id);
  m.flows = m.flows.map((f) => ({ ...f, contract: { status: "agreed" as const, producerRoleId: "r-custodian", consumerRoleId: "r-hodg", schema: `Interface specification ${f.id.toUpperCase()} in the integration catalogue`, freshnessHours: 24, ruleIds: rulesFor(f.cdeIds).length ? rulesFor(f.cdeIds) : [m.dqRules[0]!.id], version: "2.0", changeNotice: "30 days' notice to the consumer owner" } }));

  return m;
}
