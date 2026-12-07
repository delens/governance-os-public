import type { CodeList, DataContract, DataElement, DataFlow, MasterEntity, Nis2Incident, PolicyException, ProcessingActivity, ReportAsset, RetentionRule } from "./types";

const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** Halvard master data: mostly in place, with deliberate gaps (vacant supplier owner, plant and legal entity list no key attributes yet). */
export const seedMasterEntities = (): MasterEntity[] => [
  { id: "me-customer", name: "Customer", domain: "Customer", systemOfRecordId: "s-erp", hubSystemId: "s-mdm", consumerSystemIds: ["s-crm", "s-dwh", "s-board"], ownerRoleId: "r-cust-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-cust-acct"],
    matchRule: "Same VAT number; otherwise same legal name and postcode", survivorship: "ERP wins for legal name, address and credit limit; CRM wins for contact persons", records: 18400, duplicatePct: 0.8, duplicateTolerancePct: 1, attributes: [{ name: "VAT number", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Legal name", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Delivery address", rule: "most-recent", winnerSystemId: null, required: true }, { name: "Credit limit", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Contact person", rule: "source-priority", winnerSystemId: "s-crm", required: false }], completePct: 96.4, stewardQueue: 42 },
  { id: "me-supplier", name: "Supplier", domain: "Supply Chain", systemOfRecordId: "s-erp", hubSystemId: "s-mdm", consumerSystemIds: ["s-wms", "s-dwh"], ownerRoleId: "r-sc-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-leadtime", "cde-contract-end"],
    matchRule: "Same VAT number, or same IBAN", survivorship: "ERP wins for payment account details and payment terms; contract system wins for contract dates", records: 2350, duplicatePct: 0.9, duplicateTolerancePct: 1, attributes: [{ name: "VAT number", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "IBAN", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Payment terms", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Contract end date", rule: "source-priority", winnerSystemId: "s-srm", required: true }], completePct: 91.2, stewardQueue: 17 },
  { id: "me-material", name: "Material / SKU", domain: "Operations", systemOfRecordId: "s-erp", hubSystemId: null, consumerSystemIds: ["s-wms", "s-plan", "s-dwh", "s-inv"], ownerRoleId: "r-ops-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-material", "cde-bom", "cde-batch", "cde-stock"],
    matchRule: "Same manufacturer part number and unit of measure", survivorship: "ERP wins for description, unit of measure and status; the plant system wins for routing and work centre", records: 46200, duplicatePct: 0.4, duplicateTolerancePct: 0.5, attributes: [{ name: "Description", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Unit of measure", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Status", rule: "source-priority", winnerSystemId: "s-erp", required: true }, { name: "Routing and work centre", rule: "source-priority", winnerSystemId: "s-mes", required: false }], completePct: 88.5, stewardQueue: 230 },
  { id: "me-plant", name: "Plant and work centre", domain: "Operations", systemOfRecordId: "s-erp", hubSystemId: null, consumerSystemIds: ["s-wms", "s-plan", "s-dwh"], ownerRoleId: "r-ops-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-plant", "cde-yield"],
    matchRule: "Same plant code", survivorship: "ERP is the only source", records: 64, duplicatePct: 0, duplicateTolerancePct: 0 },
  { id: "me-entity", name: "Legal entity", domain: "Finance", systemOfRecordId: "s-stat", hubSystemId: null, consumerSystemIds: ["s-erp", "s-dwh"], ownerRoleId: "r-fin-owner", stewardRoleId: "r-fin-steward", cdeIds: [],
    matchRule: "Same company registration number", survivorship: "Consolidation tool wins for entity structure and ownership share", records: 23, duplicatePct: 0, duplicateTolerancePct: 0 },
];

/** Halvard code lists. The unit-of-measure list is overdue for review, which is behind the lead-time unit issue DQ-1050. */
export const seedCodeLists = (): CodeList[] => [
  { id: "cl-currency", name: "Currencies", standard: "ISO 4217", ownerRoleId: "r-fin-owner", systemId: "s-erp", values: 34, cdeIds: ["cde-rev", "cde-price", "cde-po"], changeProcess: "Follows ISO 4217 updates; Finance Data Owner approves new currencies before use", lastReviewed: day(-60), reviewDue: day(305) },
  { id: "cl-country", name: "Countries", standard: "ISO 3166-1 alpha-2", ownerRoleId: "r-cust-owner", systemId: "s-mdm", values: 249, cdeIds: ["cde-cust-acct"], changeProcess: "Follows ISO 3166 updates; MDM hub publishes to all systems", lastReviewed: day(-120), reviewDue: day(245) },
  { id: "cl-uom", name: "Units of measure", standard: "UN/ECE Recommendation 20", ownerRoleId: "r-ops-owner", systemId: "s-erp", values: 58, cdeIds: ["cde-leadtime", "cde-stock", "cde-material"], changeProcess: "Request to the Operations Data Owner; steward maps local units to Rec 20 codes", lastReviewed: day(-430), reviewDue: day(-65) },
  { id: "cl-incoterms", name: "Delivery terms", standard: "Incoterms 2020", ownerRoleId: "r-ops-owner", systemId: "s-erp", values: 11, cdeIds: ["cde-po"], changeProcess: "Fixed by the standard; reviewed when a new Incoterms edition is published", lastReviewed: day(-200), reviewDue: day(165) },
  { id: "cl-scrap", name: "Scrap and rework reasons", standard: "Internal", ownerRoleId: "r-ops-owner", systemId: "s-erp", values: 27, cdeIds: ["cde-yield"], changeProcess: "Plant quality leads propose; Operations Data Owner approves in the monthly operations review", lastReviewed: day(-40), reviewDue: day(140) },
  { id: "cl-tier", name: "Customer tiers", standard: "Internal", ownerRoleId: "r-sales-owner", systemId: "s-crm", values: 4, cdeIds: ["cde-cust-acct"], changeProcess: "Sales Data Owner approves; changes take effect at the start of a quarter", lastReviewed: day(-90), reviewDue: day(90) },
];

/** Halvard GDPR Article 30 records. The analytics lake holds personal data but no record lists it (a deliberate gap). */
export const seedProcessingActivities = (): ProcessingActivity[] => [
  { id: "pa-customers", specialCategories: "", art9Condition: "", transferSafeguard: "not-set", controllerContact: "Halvard Group, Legal department, privacy@halvard.example", dpoContact: "Data protection officer, dpo@halvard.example", role: "controller", name: "Customer account management", purpose: "Open and run customer accounts, credit checks and invoicing", lawfulBasis: "contract",
    dataSubjects: "Contact persons at business customers", dataCategories: "Name, job title, work email, work phone", recipients: "Credit insurer, tax authority on request", transfers: "None",
    retention: "Contact details 6 years after the contract ends; invoices 10 years after the financial year ends (longest national accounting period)", security: "Role-based access, encryption at rest, quarterly access review", systemIds: ["s-erp", "s-crm", "s-mdm"], ownerRoleId: "r-cust-owner", dpia: "not-needed" },
  { id: "pa-orders", specialCategories: "", art9Condition: "", transferSafeguard: "not-set", controllerContact: "Halvard Group, Legal department, privacy@halvard.example", dpoContact: "Data protection officer, dpo@halvard.example", role: "controller", name: "Order fulfilment and delivery", purpose: "Process orders and arrange delivery to customer sites", lawfulBasis: "contract",
    dataSubjects: "Customer contacts, delivery recipients", dataCategories: "Name, delivery address, phone", recipients: "Carriers and logistics partners", transfers: "None",
    retention: "6 years after delivery", security: "Role-based access, carrier data sharing agreements", systemIds: ["s-erp", "s-etl"], ownerRoleId: "r-sales-owner", dpia: "not-needed" },
  { id: "pa-marketing", specialCategories: "", art9Condition: "", controllerContact: "Halvard Group, Legal department, privacy@halvard.example", dpoContact: "Data protection officer, dpo@halvard.example", role: "controller", name: "Customer analytics and marketing", purpose: "Segment customers and measure campaign results", lawfulBasis: "legitimate-interests",
    dataSubjects: "Contact persons at business customers", dataCategories: "Name, work email, purchase history, campaign responses", recipients: "Email service provider", transfers: "United States, under the EU-US Data Privacy Framework", transferSafeguard: "adequacy",
    retention: "24 months after the last campaign response, then anonymised", security: "Pseudonymised in the warehouse, access limited to the analytics team", systemIds: ["s-crm", "s-dwh"], ownerRoleId: "r-sales-owner", dpia: "done" },
  { id: "pa-suppliers", specialCategories: "", art9Condition: "", transferSafeguard: "not-set", controllerContact: "Halvard Group, Legal department, privacy@halvard.example", dpoContact: "Data protection officer, dpo@halvard.example", role: "controller", name: "Supplier management", purpose: "Qualify suppliers, place purchase orders and pay invoices", lawfulBasis: "contract",
    dataSubjects: "Contact persons at suppliers", dataCategories: "Name, work email, phone, payment account of sole traders", recipients: "Payment provider, auditors", transfers: "None",
    retention: "Contact details 6 years after the contract ends; invoices 10 years after the financial year ends (longest national accounting period)", security: "Role-based access, dual approval for payment detail changes", systemIds: ["s-erp", "s-mdm"], ownerRoleId: "r-sc-owner", dpia: "not-needed" },
  structuredClone(HALVARD_EMPLOYEE_RECORD),
];

/** Employee administration, added so the HR data the AI rules mention has its own Article 30 record. */
export const HALVARD_EMPLOYEE_RECORD: ProcessingActivity = {
  id: "pa-employees", role: "controller", name: "Employee administration and payroll", purpose: "Employ staff, pay salaries, record working time and absence, and meet employer duties", lawfulBasis: "legal-obligation",
  dataSubjects: "Employees and temporary staff", dataCategories: "Identity, contract, salary, payment account, working time, absence",
  specialCategories: "Health data in sick-leave notes; trade union membership for dues deduction", art9Condition: "Art. 9(2)(b): obligations under employment and social security law",
  recipients: "Payroll provider, tax authority, pension and social security bodies", transfers: "None", transferSafeguard: "not-set",
  retention: "Employment plus 5 years; payroll records as long as tax and social security law requires", security: "HR-only access, encryption at rest, logging of all reads",
  systemIds: ["s-erp"], ownerRoleId: "r-hodg", dpia: "done",
  controllerContact: "Halvard Group, Legal department, privacy@halvard.example", dpoContact: "Data protection officer, dpo@halvard.example",
};

/** Halvard retention schedule. Gaps: marketing data never disposed of; the analytics lake extract has no owner. */
export const seedRetentionRules = (): RetentionRule[] => [
  { id: "rr-accounting", recordClass: "Accounting records and invoices", basis: "Accounting and tax law (period differs by country; the longest one applies)", months: 120, trigger: "End of the financial year", action: "archive", systemIds: ["s-erp", "s-dwh", "s-stat"], processingActivityIds: ["pa-customers", "pa-suppliers"], ownerRoleId: "r-fin-owner", legalHold: false, lastDisposal: day(-80) },
  { id: "rr-contacts", recordClass: "Customer contact details", basis: "Contract; no longer needed once the customer relationship ends", months: 72, trigger: "End of the customer contract", action: "delete", systemIds: ["s-crm", "s-mdm"], processingActivityIds: ["pa-customers"], ownerRoleId: "r-cust-owner", legalHold: false, lastDisposal: day(-30) },
  { id: "rr-delivery", recordClass: "Delivery and shipping records", basis: "Contract and limitation period for claims", months: 72, trigger: "Delivery date", action: "delete", systemIds: ["s-erp", "s-etl"], processingActivityIds: ["pa-orders"], ownerRoleId: "r-sales-owner", legalHold: false, lastDisposal: day(-150) },
  { id: "rr-marketing", recordClass: "Campaign and segmentation data", basis: "Legitimate interests; no longer needed after two campaign cycles", months: 24, trigger: "Last campaign response", action: "anonymise", systemIds: ["s-crm", "s-dwh"], processingActivityIds: ["pa-marketing"], ownerRoleId: "r-sales-owner", legalHold: false, lastDisposal: "" },
  { id: "rr-batch", recordClass: "Batch and lot traceability records", basis: "Product liability and recall: product lifetime plus the claim period", months: 180, trigger: "Batch release", action: "archive", systemIds: ["s-erp"], processingActivityIds: [], ownerRoleId: "r-ops-owner", legalHold: false, lastDisposal: day(-120) },
  { id: "rr-lake", recordClass: "Analytics lake extracts", basis: "Working copies for analysis; the source keeps the record", months: 12, trigger: "Extract date", action: "delete", systemIds: ["s-lake"], processingActivityIds: [], ownerRoleId: "r-hodg", legalHold: false, lastDisposal: day(-200) },
];

const REPORT_META: Record<string, Omit<ReportAsset, "id" | "name" | "cdeIds">> = {
  "Annual financial statements": { systemId: "s-stat", ownerRoleId: "r-fin-owner", audience: "external", status: "certified", certifiedOn: day(-120), recertifyDue: day(245) },
  "Statutory accounts": { systemId: "s-stat", ownerRoleId: "r-fin-owner", audience: "regulator", status: "certified", certifiedOn: day(-25), recertifyDue: day(340) },
  "Board KPI pack": { systemId: "s-board", ownerRoleId: "r-sales-owner", audience: "board", status: "in-review", certifiedOn: "", recertifyDue: "" },
  "Management dashboard": { systemId: "s-board", ownerRoleId: "r-coo", audience: "management", status: "certified", certifiedOn: day(-60), recertifyDue: day(305) },
  "Inventory report": { systemId: "s-inv", ownerRoleId: "r-ops-owner", audience: "operational", status: "not-certified", certifiedOn: "", recertifyDue: "" },
  "Supplier scorecard": { systemId: "s-inv", ownerRoleId: "r-ops-owner", audience: "management", status: "not-certified", certifiedOn: "", recertifyDue: "" },
  "Production yield report": { systemId: "s-board", ownerRoleId: "r-ops-owner", audience: "management", status: "in-review", certifiedOn: "", recertifyDue: "" },
  "Production cost report": { systemId: "s-dwh", ownerRoleId: "r-fin-owner", audience: "management", status: "certified", certifiedOn: day(-90), recertifyDue: day(275) },
  "Traceability report": { systemId: "s-erp", ownerRoleId: "r-ops-owner", audience: "regulator", status: "certified", certifiedOn: day(-45), recertifyDue: day(320) },
};

/** The demo's reports register, built from the reports its CDEs feed. */
export function seedReports(cdes: DataElement[]): ReportAsset[] {
  return Object.entries(REPORT_META).map(([name, meta]) => ({
    id: `rp-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, ...meta, cdeIds: cdes.filter((c) => c.regulatoryReports.includes(name)).map((c) => c.id),
  }));
}

/** Data contracts on the demo flows: the finance chain is agreed, customer master flows are in draft. */
export function withSeedContracts(flows: DataFlow[]): DataFlow[] {
  const agreed = (producer: string, consumer: string, schema: string, hours: number, ruleIds: string[]): DataContract => ({ status: "agreed", producerRoleId: producer, consumerRoleId: consumer, schema, freshnessHours: hours, ruleIds, version: "1.2", changeNotice: "30 days' notice to the consumer owner; breaking changes approved in the data council" });
  const c: Record<string, DataContract> = {
    f1: agreed("r-fin-owner", "r-custodian", "ERP sales and finance extract, schema in the integration repository", 24, ["amount_populated", "record_id_populated"]),
    f6: agreed("r-custodian", "r-fin-steward", "Warehouse sales and finance model v3", 24, ["amount_populated", "record_id_unique"]),
    f7: agreed("r-fin-steward", "r-fin-owner", "Consolidation input file layout v5", 48, ["amount_non_negative"]),
    f2: { ...agreed("r-sales-owner", "r-cust-owner", "", 24, []), status: "draft" },
    f5: { ...agreed("r-cust-owner", "r-custodian", "", 24, []), status: "draft" },
  };
  return flows.map((f) => (c[f.id] ? { ...f, contract: c[f.id]! } : f));
}

const at = (offset: number, time: string) => `${day(offset)}T${time}`;

/** Halvard NIS2 incidents: a significant one on the plant network, reported inside all three deadlines, and a minor one that needs no report. */
export const seedNis2Incidents = (): Nis2Incident[] => [
  { id: "inc-plant-malware", title: "Malware on the plant network stopped one production line", detectedOn: at(-34, "06:40"), systemIds: ["s-mes"], significant: true, earlyWarningOn: at(-34, "13:15"), notifiedOn: at(-32, "09:20"), finalReportOn: at(-9, "10:00") },
  { id: "inc-phishing", title: "Phishing email opened by a planner, account reset the same day", detectedOn: at(-12, "10:05"), systemIds: ["s-plan"], significant: false, earlyWarningOn: "", notifiedOn: "", finalReportOn: "" },
];

/** Halvard policy exceptions: one running inside its dates, one past its end date, one still waiting for a decision. */
export const seedPolicyExceptions = (): PolicyException[] => [
  { id: "px-supplier-migration", title: "Supplier records changed without the second check during the plant system migration", policy: "Master data change control standard", requesterRoleId: "r-ops-owner", reason: "The migration loads about 4,000 supplier records in two weekends; the second check would hold the plant cutover by three weeks. Every change is logged and sampled afterwards.", requestedOn: day(-45), expiresOn: day(40), residualRisk: "medium", approverRoleId: "r-cdo", status: "approved", processId: "p-policy" },
  { id: "px-campaign-emails", title: "Campaign contact list kept 24 months instead of 12", policy: "Retention schedule", requesterRoleId: "r-cust-owner", reason: "Seasonal campaigns reuse last year's list; consent is refreshed at the next campaign.", requestedOn: day(-200), expiresOn: day(-12), residualRisk: "high", approverRoleId: "r-hodg", status: "approved", processId: "p-policy" },
  { id: "px-pricing-sandbox", title: "Pricing study uses unmasked order lines in the analytics sandbox", policy: "Data classification and handling standard", requesterRoleId: "r-sales-owner", reason: "Masking breaks the joins the study needs; access limited to two analysts for eight weeks.", requestedOn: day(-6), expiresOn: day(50), residualRisk: "high", approverRoleId: null, status: "requested", processId: "p-policy" },
];
