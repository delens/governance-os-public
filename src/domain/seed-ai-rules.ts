import type { AiRule } from "./types";

/** Dates are relative to today so review status stays meaningful whenever the demo is opened. */
const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** AI data usage rules of the Halvard Group demo. A few gaps are left on purpose so the page has something to fix. */
export const AI_RULES: AiRule[] = [
  { id: "air-mailboxes", source: "Shared mailboxes (sales, orders, support)", systemId: null, ownerRoleId: "r-sales-owner", sensitivity: "Personal data", permission: "Internal AI tools only",
    tools: "Halvard Assistant (internal pilot)", conditions: "Summaries and draft replies only. A person checks every reply before it is sent. HR and legal mailboxes are excluded.", logged: true, reviewed: day(-45) },
  { id: "air-crm", source: "CRM customer records", systemId: "s-crm", ownerRoleId: "r-cust-owner", sensitivity: "Personal data", permission: "Allowed if anonymised",
    tools: "Halvard Assistant, analytics notebooks", conditions: "Remove names, emails and phone numbers first. Report at segment level, not per customer.", logged: true, reviewed: day(-100) },
  { id: "air-customer-files", source: "Customer complaints and correspondence files", systemId: null, ownerRoleId: "r-cust-owner", sensitivity: "Personal data", permission: "Not allowed",
    tools: "", conditions: "Stays closed until the privacy lead has reviewed a safe way to redact these files.", logged: true, reviewed: day(-30) },
  { id: "air-supplier-contracts", source: "Supplier contracts", systemId: null, ownerRoleId: "r-sc-owner", sensitivity: "Confidential", permission: "Internal AI tools only",
    tools: "Halvard Assistant", conditions: "No contract text in public AI tools. Pricing clauses stay out of prompts.", logged: true, reviewed: day(-400) },
  { id: "air-orders", source: "Sales orders and invoices", systemId: "s-erp", ownerRoleId: "r-fin-owner", sensitivity: "Confidential", permission: "Internal AI tools only",
    tools: "Halvard Assistant, planning copilot", conditions: "Order lines and totals only. Customer contact details are removed.", logged: true, reviewed: day(-90) },
  { id: "air-product-specs", source: "Product specifications and drawings", systemId: null, ownerRoleId: "r-architect", sensitivity: "Confidential", permission: "Internal AI tools only",
    tools: "Halvard Assistant", conditions: "Own designs only. Customer-supplied drawings are excluded.", logged: false, reviewed: day(-150) },
  { id: "air-catalogue", source: "Public catalogue and marketing copy", systemId: null, ownerRoleId: "r-sales-owner", sensitivity: "Public", permission: "Allowed",
    tools: "Any tool on the approved AI tools list", conditions: "Check facts and prices before publishing.", logged: false, reviewed: day(-30) },
  { id: "air-warehouse", source: "Warehouse and stock data", systemId: "s-wms", ownerRoleId: null, sensitivity: "Internal", permission: "Allowed",
    tools: "Planning copilot", conditions: "", logged: false, reviewed: day(-200) },
  { id: "air-hr", source: "Employee records", systemId: null, ownerRoleId: "r-hodg", sensitivity: "Personal data", permission: null,
    tools: "", conditions: "", logged: false, reviewed: null },
  { id: "air-meetings", source: "Meeting recordings and transcripts", systemId: null, ownerRoleId: "r-coo", sensitivity: "Personal data", permission: "Allowed",
    tools: "", conditions: "", logged: false, reviewed: day(-420) },
];
