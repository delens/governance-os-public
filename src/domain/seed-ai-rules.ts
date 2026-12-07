import type { AiRule, AiTool } from "./types";

/** Dates are relative to today so review status stays meaningful whenever the demo is opened. */
const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** Managed list of AI tools the Halvard Group has approved for some uses. */
export const AI_TOOLS: AiTool[] = [
  { id: "tool-halvard-assistant", name: "Halvard Assistant", dpa: "signed", training: "no", retention: "30 days, EU data centre" },
  { id: "tool-notebooks", name: "Analytics notebooks", dpa: "signed", training: "no", retention: "Runs inside our cloud account" },
  { id: "tool-planning", name: "Planning copilot", dpa: "in-progress", training: "unknown", retention: "" },
  { id: "tool-approved-public", name: "Approved public tools", dpa: "none", training: "yes", retention: "Vendor default" },
];

/** AI data usage rules of the Halvard Group demo. A few gaps are left on purpose so the page has something to fix. */
export const AI_RULES: AiRule[] = [
  { id: "air-mailboxes", source: "Shared mailboxes (sales, orders, support)", systemId: null, cdeIds: ["cde-cust-id", "cde-order"], ownerRoleId: "r-sales-owner", sensitivity: "Personal data", permission: "Internal AI tools only",
    tools: "Halvard Assistant", toolIds: ["tool-halvard-assistant"], purpose: "support", aiActRisk: "limited", actRole: "deployer",
    conditions: "Summaries and draft replies only. A person checks every reply before it is sent. HR and legal mailboxes are excluded.", notes: "", logged: true, reviewed: day(-45) },
  { id: "air-crm", source: "CRM customer records", systemId: "s-crm", cdeIds: ["cde-cust-id", "cde-cust-acct", "cde-seg", "cde-tier"], ownerRoleId: "r-cust-owner", sensitivity: "Personal data", permission: "Allowed if anonymised",
    tools: "Halvard Assistant, Analytics notebooks", toolIds: ["tool-halvard-assistant", "tool-notebooks"], purpose: "forecasting", aiActRisk: "limited", actRole: "deployer",
    conditions: "Remove names, emails and phone numbers first. Report at segment level, not per customer.", notes: "", logged: true, reviewed: day(-100) },
  { id: "air-customer-files", source: "Customer complaints and correspondence files", systemId: null, cdeIds: ["cde-cust-id", "cde-cust-acct"], ownerRoleId: "r-cust-owner", sensitivity: "Personal data", permission: "Not allowed",
    tools: "", toolIds: [], purpose: "support", aiActRisk: "limited", actRole: "deployer",
    conditions: "Stays closed until the privacy lead has reviewed a safe way to redact these files.", notes: "", logged: true, reviewed: day(-30) },
  { id: "air-supplier-contracts", source: "Supplier contracts", systemId: null, cdeIds: ["cde-contract-end", "cde-leadtime"], ownerRoleId: "r-sc-owner", sensitivity: "Confidential", permission: "Internal AI tools only",
    tools: "Halvard Assistant", toolIds: ["tool-halvard-assistant"], purpose: "drafting", aiActRisk: "limited", actRole: "deployer",
    conditions: "Commercial secret: no contract text or price lists in public AI tools. Pricing clauses stay out of prompts.", notes: "", logged: true, reviewed: day(-400) },
  { id: "air-orders", source: "Sales orders and invoices", systemId: "s-erp", cdeIds: ["cde-order", "cde-rev", "cde-ccy", "cde-price"], ownerRoleId: "r-fin-owner", sensitivity: "Confidential", permission: "Internal AI tools only",
    tools: "Halvard Assistant, Planning copilot", toolIds: ["tool-halvard-assistant", "tool-planning"], purpose: "forecasting", aiActRisk: "limited", actRole: "deployer",
    conditions: "Order lines and totals only. Customer contact details are removed.", notes: "", logged: true, reviewed: day(-90) },
  { id: "air-product-specs", source: "Engineering drawings, specifications and bills of materials (trade secret)", systemId: null, cdeIds: ["cde-material", "cde-bom"], ownerRoleId: "r-architect", sensitivity: "Confidential", permission: "Internal AI tools only",
    tools: "Halvard Assistant", toolIds: ["tool-halvard-assistant"], purpose: "quality-check", aiActRisk: "limited", actRole: "deployer",
    conditions: "Our IP: own designs only, no training on them by the tool provider, prompts not kept. Customer-supplied drawings are excluded.", notes: "", logged: false, reviewed: day(-150) },
  { id: "air-catalogue", source: "Public catalogue and marketing copy", systemId: null, cdeIds: ["cde-price", "cde-prod"], ownerRoleId: "r-sales-owner", sensitivity: "Public", permission: "Allowed",
    tools: "Approved public tools", toolIds: ["tool-approved-public"], purpose: "drafting", aiActRisk: "minimal", actRole: "deployer",
    conditions: "Check facts and prices before publishing.", notes: "", logged: false, reviewed: day(-30) },
  { id: "air-warehouse", source: "Warehouse and stock data", systemId: "s-wms", cdeIds: ["cde-stock", "cde-safety"], ownerRoleId: null, sensitivity: "Internal", permission: "Allowed",
    tools: "Planning copilot", toolIds: ["tool-planning"], purpose: "forecasting", aiActRisk: "minimal", actRole: "deployer",
    conditions: "", notes: "", logged: false, reviewed: day(-200) },
  { id: "air-hr", source: "Employee records", systemId: null, cdeIds: [], ownerRoleId: "r-hodg", sensitivity: "Personal data", permission: null,
    tools: "", toolIds: [], purpose: null, aiActRisk: null, actRole: "deployer",
    conditions: "", notes: "", logged: false, reviewed: null },
  { id: "air-meetings", source: "Meeting recordings and transcripts", systemId: null, cdeIds: [], ownerRoleId: "r-coo", sensitivity: "Personal data", permission: "Allowed",
    tools: "", toolIds: [], purpose: "drafting", aiActRisk: "limited", actRole: "deployer",
    conditions: "", notes: "", logged: false, reviewed: day(-420) },
];
