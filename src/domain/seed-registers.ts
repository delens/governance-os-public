import type { CodeList, MasterEntity, ProcessingActivity } from "./types";

const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** Halvard master data: mostly in place, with two deliberate gaps (vacant supplier owner, no survivorship rule for materials). */
export const seedMasterEntities = (): MasterEntity[] => [
  { id: "me-customer", name: "Customer", domain: "Customer", systemOfRecordId: "s-erp", hubSystemId: "s-mdm", consumerSystemIds: ["s-crm", "s-dwh", "s-board"], ownerRoleId: "r-cust-owner", stewardRoleId: "r-sales-steward", cdeIds: ["cde-cust-acct"],
    matchRule: "Same VAT number; otherwise same legal name and postcode", survivorship: "ERP wins for legal name, address and credit limit; CRM wins for contact persons", records: 18400, duplicatePct: 0.8, duplicateTolerancePct: 1 },
  { id: "me-supplier", name: "Supplier", domain: "Supply Chain", systemOfRecordId: "s-erp", hubSystemId: "s-mdm", consumerSystemIds: ["s-wms", "s-dwh"], ownerRoleId: "r-sc-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-leadtime", "cde-contract-end"],
    matchRule: "Same VAT number, or same IBAN", survivorship: "ERP wins for payment account details and payment terms; contract system wins for contract dates", records: 2350, duplicatePct: 0.9, duplicateTolerancePct: 1 },
  { id: "me-material", name: "Material / SKU", domain: "Operations", systemOfRecordId: "s-erp", hubSystemId: null, consumerSystemIds: ["s-wms", "s-plan", "s-dwh", "s-inv"], ownerRoleId: "r-ops-owner", stewardRoleId: "r-sc-steward", cdeIds: ["cde-material", "cde-bom", "cde-batch", "cde-stock"],
    matchRule: "Same manufacturer part number and unit of measure", survivorship: "", records: 46200, duplicatePct: 0.4, duplicateTolerancePct: 0.5 },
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
  { id: "pa-customers", name: "Customer account management", purpose: "Open and run customer accounts, credit checks and invoicing", lawfulBasis: "contract",
    dataSubjects: "Contact persons at business customers", dataCategories: "Name, job title, work email, work phone", recipients: "Credit insurer, tax authority on request", transfers: "None",
    retention: "Contract term plus 6 years for invoices", security: "Role-based access, encryption at rest, quarterly access review", systemIds: ["s-erp", "s-crm", "s-mdm"], ownerRoleId: "r-cust-owner", dpia: "not-needed" },
  { id: "pa-orders", name: "Order fulfilment and delivery", purpose: "Process orders and arrange delivery to customer sites", lawfulBasis: "contract",
    dataSubjects: "Customer contacts, delivery recipients", dataCategories: "Name, delivery address, phone", recipients: "Carriers and logistics partners", transfers: "None",
    retention: "6 years after delivery", security: "Role-based access, carrier data sharing agreements", systemIds: ["s-erp", "s-etl"], ownerRoleId: "r-sales-owner", dpia: "not-needed" },
  { id: "pa-marketing", name: "Customer analytics and marketing", purpose: "Segment customers and measure campaign results", lawfulBasis: "legitimate-interests",
    dataSubjects: "Contact persons at business customers", dataCategories: "Name, work email, purchase history, campaign responses", recipients: "Email service provider", transfers: "United States, under the EU-US Data Privacy Framework",
    retention: "", security: "Pseudonymised in the warehouse, access limited to the analytics team", systemIds: ["s-crm", "s-dwh"], ownerRoleId: "r-sales-owner", dpia: "done" },
  { id: "pa-suppliers", name: "Supplier management", purpose: "Qualify suppliers, place purchase orders and pay invoices", lawfulBasis: "contract",
    dataSubjects: "Contact persons at suppliers", dataCategories: "Name, work email, phone, payment account of sole traders", recipients: "Payment provider, auditors", transfers: "None",
    retention: "Contract term plus 6 years", security: "Role-based access, dual approval for payment detail changes", systemIds: ["s-erp", "s-mdm"], ownerRoleId: "r-sc-owner", dpia: "not-needed" },
];
