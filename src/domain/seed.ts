import { DIAGNOSTIC, mapLegacyAnswers } from "./diagnostic";
import { KNOWLEDGE_AREAS } from "./knowledge";
import { MISSIONS } from "./missions";
import { ARTEFACTS, FLOWS, SYSTEMS, TERMS, TRACE_FLOWS, TRACE_SYSTEMS } from "./seed-catalog";
import { AI_RULES, AI_TOOLS } from "./seed-ai-rules";
import { AI_CONTROL, AI_KPI, addAiRulesTracking, normalizeAiModel } from "./engine/ai-rules";
import { normalizeStructuredModel } from "./engine/structured";
import { DEMO_AWAITING_REVIEW, demoReviewer, isDemoDelivered, seedDelivery } from "./seed-delivery";
import { isDelivered } from "./engine/delivery";
import { alignKpiHistory } from "./engine/metrics";
import { applyDemoControlTests, applyDemoCosts, seedAuditLog, seedCdeQuality, seedDocuments, seedPeriods } from "./seed-records";
import { snapshotNow } from "./engine/periods";

const SEED_BACK: Record<string, number> = { "pd-seed-00": 3, "pd-seed-01": 2, "pd-seed-1": 1 };
import { bandsFromMinimum, normalizeDqRule } from "./engine/dq";
import type { ItemReview } from "./types";
import { NIS2_MEASURES } from "./types";

/**
 * Delivery evidence was added without a schema bump. A saved model without it keeps every status as it is:
 * the demo gets its demo evidence for the items it already shows as under way, and a person's own model starts
 * empty, so anything they had marked Done is flagged "evidence missing" instead of being lost.
 */
function normalizeDelivery(m: ModelState): ModelState {
  if (m.delivery && typeof m.delivery === "object") return m;
  if (m.kind === "own") return { ...m, delivery: {} };
  const started = (id: string) => ((m.activityStatus ?? {})[id] ?? "not_started") !== "not_started" || ((m.artefacts ?? {})[id] ?? "Missing") !== "Missing";
  return { ...m, delivery: Object.fromEntries(Object.entries(seedDelivery()).filter(([id]) => started(id))) };
}

const REVIEW_STATES = new Set(["awaiting", "approved", "sent_back"]);

/**
 * Evidence review arrived without a schema bump. Every load keeps review records well-formed, and items saved
 * before review existed are sorted out once: Done/Approved without full evidence stay "evidence missing";
 * with full evidence they wait for review. In the demo, items the demo itself shows as delivered keep their
 * approval, so returning visitors see the same coverage as before.
 */
function normalizeReviews(m: ModelState): ModelState {
  const delivery = m.delivery ?? {};
  let changed = false;
  const next: NonNullable<ModelState["delivery"]> = {};
  for (const [id, d] of Object.entries(delivery)) {
    if (!d || typeof d !== "object") { changed = true; continue; }
    let review: ItemReview | undefined;
    const raw = (d as { review?: unknown }).review as Partial<ItemReview> | undefined;
    if (raw && typeof raw === "object" && typeof raw.state === "string" && REVIEW_STATES.has(raw.state)) {
      review = { state: raw.state, at: typeof raw.at === "string" ? raw.at.slice(0, 10) : "" };
      if (typeof raw.reviewerRoleId === "string") review.reviewerRoleId = raw.reviewerRoleId;
      if (typeof raw.note === "string" && raw.note.trim()) review.note = raw.note.trim().slice(0, 200);
    } else if (raw !== undefined) changed = true;
    const entry = { criteria: Array.isArray(d.criteria) ? d.criteria : [], evidence: d.evidence && typeof d.evidence === "object" ? d.evidence : {} };
    next[id] = review ? { ...entry, review } : entry;
    const same = !review ? raw === undefined
      : raw?.state === review.state && raw?.at === review.at && raw?.reviewerRoleId === review.reviewerRoleId && raw?.note === review.note
        && Object.keys(raw ?? {}).every((k) => k in review);
    if (!same) changed = true;
  }
  let out: ModelState = changed ? { ...m, delivery: next } : m;
  // Legacy items: submitted and fully evidenced, but saved before review existed.
  const submitted = (id: string) => (out.activityStatus ?? {})[id] === "done" || (out.artefacts ?? {})[id] === "Approved";
  const legacy = Object.keys(out.delivery ?? {}).filter((id) => !out.delivery![id]!.review && submitted(id) && isDelivered(out, id));
  if (legacy.length) {
    const del = { ...(out.delivery ?? {}) };
    for (const id of legacy) {
      const keepApproval = out.kind !== "own" && isDemoDelivered(id) && !DEMO_AWAITING_REVIEW.has(id);
      del[id] = { ...del[id]!, review: keepApproval ? { state: "approved", reviewerRoleId: demoReviewer(id), at: "2026-11-20" } : { state: "awaiting", at: new Date().toISOString().slice(0, 10) } };
    }
    out = { ...out, delivery: del };
  }
  return out;
}

function normalizeModel(m: ModelState): ModelState {
  return withSyncedLineage(normalizeReviews(normalizeDelivery(normalizeStructuredModel(normalizeAiModel(normalizeDqRules(m))))));
}

/**
 * Data quality rules saved before threshold bands and the business / technical split: every rule becomes a
 * business rule with bands derived from its minimum, owned by its first CDE's owner. A saved demo also gets the
 * demo's technical rules for the business rules it still has.
 */
/** Steward time measure: share of steward seats filled by someone with at least half their time for governance. */
const K8 = { name: "Stewards with enough time for governance", formula: "Steward seats with a named person at 50% or more availability / all steward seats", history: [33, 33, 33, 67, 67, 67] };

export function normalizeDqRules(m: ModelState): ModelState {
  if (!Array.isArray(m.dqRules)) return m;
  const legacy = m.dqRules.some((r) => !("kind" in r));
  if (!legacy && m.dqRules.every((r) => typeof r.target === "number" && typeof r.acceptable === "number")) return m;
  let rules = m.dqRules.map((r) => {
    const n = normalizeDqRule(r);
    if (!("kind" in r) && n.kind === "business" && n.ownerRoleId === undefined) {
      const owner = (m.cdes ?? []).find((c) => c.id === n.links[0]?.cdeId)?.ownerRoleId ?? null;
      return { ...n, ownerRoleId: owner };
    }
    return n;
  });
  if (legacy && m.kind !== "own" && !rules.some((r) => r.kind === "technical")) {
    rules = [...rules, ...structuredClone(DQ_TECH_RULES).filter((t) => rules.some((r) => r.id === t.implementsRuleId) && !rules.some((r) => r.id === t.id))];
  }
  return { ...m, dqRules: rules };
}

import { ACTIVITY_STATUS, ADOPTION_SEED, AREA_METRIC_VALUES, COMMS_PLAN, ETHICS_REVIEWS, EXTRA_ARTEFACTS } from "./seed-practice";
import { STARTER_BODIES, STARTER_ROLES } from "./starter-roles";
import type { AiDataset, AiRule, Control, DQIssue, DataSystem, DQRule, DataElement, Kpi, ModelState, Process, Role, SimulationRun, Workflow } from "./types";
import { SCENARIOS } from "./scenarios";
import { defaultChoices, simulate } from "./engine/simulation";
import { seedCodeLists, seedMasterEntities, seedNis2Incidents, seedPolicyExceptions, seedProcessingActivities, seedReports, seedRetentionRules, withSeedContracts } from "./seed-registers";
import { syncLineage, withSyncedLineage } from "./engine/lineage";

export const SCHEMA_VERSION = "govos/3.0";
/** Demo dates are relative to today (09:00 UTC) so SLA status stays meaningful whenever the demo is opened or reset. The newest logged issue is dated today so the 6-month issue trend always has activity in the current month, including on the 1st. */
const BASE = (() => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), 9, 0, 0); })();
const d = (days: number) => new Date(BASE + days * 86400000).toISOString();
/** A resolution deadline runs to the end of its day (UTC), so "due today" never reads as breached after 09:00 UTC. */
const due = (days: number) => new Date(BASE + days * 86400000 + (15 * 3600 - 1) * 1000).toISOString();

export const QUESTIONS = DIAGNOSTIC;


const ROLES: Role[] = [
  { id: "r-cdo", name: "Chief Data Officer", bodyId: "b-council", holder: "Elena Marsh", capacity: 60 },
  { id: "r-hodg", name: "Head of Data Governance", bodyId: "b-cdo", holder: "David Okafor", capacity: 70, backupRoleId: "r-cdo" },
  { id: "r-fin-owner", name: "Finance Data Owner", bodyId: "b-owners", holder: "Priya Raman", domain: "Finance", capacity: 55, backupRoleId: "r-hodg" },
  { id: "r-sales-owner", name: "Sales Data Owner", bodyId: "b-owners", holder: "Marco Bellini", domain: "Sales", capacity: 60, backupRoleId: "r-coo" },
  { id: "r-sc-owner", name: "Supply Chain Data Owner", bodyId: "b-owners", holder: null, domain: "Supply Chain", capacity: 0 },
  { id: "r-ops-owner", name: "Operations Data Owner", bodyId: "b-owners", holder: "Lukas Weber", domain: "Operations", capacity: 55, backupRoleId: "r-coo" },
  { id: "r-cust-owner", name: "Customer Data Owner", bodyId: "b-owners", holder: "Hannah Lee", domain: "Customer", capacity: 65, backupRoleId: "r-hodg" },
  { id: "r-fin-steward", name: "Finance Data Steward", bodyId: "b-stewards", holder: "Tom Hale", domain: "Finance", capacity: 40, backupRoleId: "r-sales-steward" },
  { id: "r-sales-steward", name: "Sales Data Steward", bodyId: "b-stewards", holder: "Aisha Khan", domain: "Sales", capacity: 75, backupRoleId: "r-fin-steward" },
  { id: "r-sc-steward", name: "Supply Chain Data Steward", bodyId: "b-stewards", holder: "Lena Vogel", domain: "Supply Chain", capacity: 70 },
  { id: "r-custodian", name: "Data Platform Custodian", bodyId: "b-custodians", holder: "Raj Patel", domain: "IT", capacity: 65, backupRoleId: "r-architect" },
  { id: "r-dq-lead", name: "DQ Lead", bodyId: "b-dq", holder: "Sofia Mendes", domain: "Operations", capacity: 70, backupRoleId: "r-hodg" },
  { id: "r-compliance-lead", name: "Compliance Reporting Lead", bodyId: "b-owners", holder: "James Carter", domain: "Finance", capacity: 50, backupRoleId: "r-fin-owner" },
  { id: "r-ai-lead", name: "AI Governance Liaison", bodyId: "b-cdo", holder: "Nadia Petrov", domain: "Sales", capacity: 60 },
  { id: "r-architect", name: "Data Architect", bodyId: "b-custodians", holder: "Oliver Brandt", domain: "IT", capacity: 60, backupRoleId: "r-custodian" },
  { id: "r-coo", name: "COO Delegate", bodyId: "b-council", holder: "Samuel Wright", domain: "Operations", capacity: 45, backupRoleId: "r-cdo" },
  { id: "r-records", name: "Records Manager", bodyId: "b-cdo", holder: "Claire Dumont", domain: "Operations", capacity: 70, backupRoleId: "r-hodg" },
  { id: "r-scientist", name: "Data Scientist", bodyId: "b-cdo", holder: "Kenji Mori", domain: "Operations", capacity: 65, backupRoleId: "r-ai-lead" },
];

const WORKFLOWS: Workflow[] = [
  { id: "wf-glossary", processId: "p-glossary", name: "Glossary term approval", steps: [
    { id: "s1", name: "Draft term definition", roleId: "r-fin-steward", slaHours: 24, escalationRoleId: "r-hodg", escalateAfterHours: 36 },
    { id: "s2", name: "Domain owner review", roleId: "r-fin-owner", slaHours: 48, escalationRoleId: "r-hodg", escalateAfterHours: 60 },
    { id: "s3", name: "Governance approval", roleId: "r-hodg", slaHours: 24, escalationRoleId: "r-cdo", escalateAfterHours: 36 },
    { id: "s4", name: "Publish to catalog", roleId: "r-custodian", slaHours: 8, escalationRoleId: "r-hodg", escalateAfterHours: 12 },
  ] },
  { id: "wf-dq", processId: "p-dq", name: "DQ issue resolution", steps: [
    { id: "s1", name: "Triage and severity rating", roleId: "r-dq-lead", slaHours: 8, escalationRoleId: "r-hodg", escalateAfterHours: 12 },
    { id: "s2", name: "Root cause analysis", roleId: "r-fin-steward", slaHours: 24, escalationRoleId: "r-fin-owner", escalateAfterHours: 36 },
    { id: "s3", name: "Technical remediation", roleId: "r-custodian", slaHours: 72, escalationRoleId: "r-hodg", escalateAfterHours: 48 },
    { id: "s4", name: "Validate fix and close", roleId: "r-dq-lead", slaHours: 12, escalationRoleId: "r-hodg", escalateAfterHours: 24 },
  ] },
  { id: "wf-cde", processId: "p-cde-cert", name: "CDE certification", steps: [
    { id: "s1", name: "Prepare certification evidence", roleId: "r-sales-steward", slaHours: 24, escalationRoleId: "r-sales-owner", escalateAfterHours: 36 },
    { id: "s2", name: "Owner certifies definition & quality", roleId: "r-fin-owner", slaHours: 48, escalationRoleId: "r-hodg", escalateAfterHours: 72 },
    { id: "s3", name: "Compliance reporting sign-off", roleId: "r-compliance-lead", slaHours: 24, escalationRoleId: "r-coo", escalateAfterHours: 36 },
    { id: "s4", name: "Register certification", roleId: "r-hodg", slaHours: 8, escalationRoleId: "r-cdo", escalateAfterHours: 12 },
  ] },
  { id: "wf-lineage", processId: "p-lineage", name: "Lineage attestation", steps: [
    { id: "s1", name: "Compile lineage evidence", roleId: "r-sc-steward", slaHours: 24, escalationRoleId: "r-hodg", escalateAfterHours: 36 },
    { id: "s2", name: "Technical lineage validation", roleId: "r-custodian", slaHours: 24, escalationRoleId: "r-architect", escalateAfterHours: 36 },
    { id: "s3", name: "Owner attestation", roleId: "r-sc-owner", slaHours: 24 },
    { id: "s4", name: "COO attestation sign-off", roleId: "r-coo", slaHours: 24, escalationRoleId: "r-cdo", escalateAfterHours: 36 },
  ] },
  { id: "wf-policy", processId: "p-policy", name: "Policy exception", steps: [
    { id: "s1", name: "Submit exception request", roleId: "r-compliance-lead", slaHours: 8, escalationRoleId: "r-hodg", escalateAfterHours: 12 },
    { id: "s2", name: "Impact assessment", roleId: "r-hodg", slaHours: 24, escalationRoleId: "r-cdo", escalateAfterHours: 36 },
    { id: "s3", name: "Exception decision", roleId: "r-cdo", slaHours: 48, escalationRoleId: "r-coo", escalateAfterHours: 72 },
    { id: "s4", name: "Log and monitor exception", roleId: "r-dq-lead", slaHours: 8, escalationRoleId: "r-hodg", escalateAfterHours: 12 },
  ] },
  { id: "wf-onboard", processId: "p-onboard", name: "New source onboarding", steps: [
    { id: "s1", name: "Register source system", roleId: "r-architect", slaHours: 24, escalationRoleId: "r-hodg", escalateAfterHours: 36 },
    { id: "s2", name: "Map technical lineage", roleId: "r-custodian", slaHours: 72, escalationRoleId: "r-architect", escalateAfterHours: 96 },
    { id: "s3", name: "Define DQ rules", roleId: "r-dq-lead", slaHours: 48, escalationRoleId: "r-hodg", escalateAfterHours: 60 },
    { id: "s4", name: "CDE impact review", roleId: "r-sales-owner", slaHours: 48, escalationRoleId: "r-coo", escalateAfterHours: 72 },
    { id: "s5", name: "Go-live approval", roleId: "r-hodg", slaHours: 24, escalationRoleId: "r-cdo", escalateAfterHours: 36 },
  ] },
];

const C = (id: string, name: string, domain: DataElement["domain"], owner: string | null, steward: string | null, reports: string[], lineage: number, certified: boolean): DataElement =>
  ({ id, name, domain, ownerRoleId: owner, stewardRoleId: steward, regulatoryReports: reports, lineageCoverage: lineage, certified });

const CDES: DataElement[] = [
  C("cde-rev", "Net Revenue", "Sales", "r-sales-owner", "r-sales-steward", ["Annual financial statements", "Management dashboard", "Board KPI pack"], 78, true),
  C("cde-cust-acct", "Customer Account Number", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Annual financial statements"], 92, true),
  C("cde-margin", "Gross Margin", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Management dashboard"], 64, false),
  C("cde-stock", "Inventory on Hand", "Supply Chain", null, "r-sc-steward", ["Inventory report", "Management dashboard"], 55, false),
  C("cde-leadtime", "Supplier Lead Time", "Supply Chain", null, "r-sc-steward", ["Supplier scorecard"], 68, false),
  C("cde-seg", "Customer Segment", "Customer", null, "r-sales-steward", ["Annual financial statements", "Board KPI pack"], 35, false),
  C("cde-price", "Unit Price", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Board KPI pack"], 70, true),
  C("cde-forecast", "Demand Forecast", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Management dashboard"], 81, true),
  C("cde-gl", "GL Account Balance", "Finance", "r-fin-owner", "r-fin-steward", ["Annual financial statements"], 95, true),
  C("cde-entity", "Legal Entity", "Finance", "r-fin-owner", "r-fin-steward", ["Annual financial statements", "Statutory accounts"], 88, true),
  C("cde-discount", "Discount Rate", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts"], 74, true),
  C("cde-returns", "Return Rate", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts"], 60, false),
  C("cde-po", "Purchase Order Value", "Supply Chain", "r-ops-owner", "r-sc-steward", ["Inventory report"], 72, false),
  C("cde-safety", "Safety Stock Level", "Supply Chain", "r-ops-owner", "r-sc-steward", ["Supplier scorecard"], 58, false),
  C("cde-overdue", "Overdue Invoice Flag", "Finance", "r-fin-owner", "r-fin-steward", ["Annual financial statements"], 83, true),
  C("cde-provision", "Bad Debt Provision", "Finance", "r-fin-owner", "r-fin-steward", ["Annual financial statements"], 79, true),
  C("cde-opex", "Operating Expenses", "Finance", "r-fin-owner", "r-fin-steward", ["Annual financial statements", "Board KPI pack"], 90, true),
  C("cde-ctry", "Ship-to Country", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Board KPI pack"], 86, true),
  C("cde-cust-id", "Customer Identifier", "Customer", "r-cust-owner", "r-sales-steward", ["Annual financial statements"], 72, false),
  C("cde-contract-end", "Supplier Contract End Date", "Supply Chain", "r-ops-owner", "r-sc-steward", ["Inventory report", "Supplier scorecard"], 66, false),
  C("cde-material", "Material Number (SKU)", "Operations", "r-ops-owner", "r-sc-steward", ["Inventory report", "Production yield report"], 74, true),
  C("cde-bom", "Bill of Materials Version", "Operations", "r-ops-owner", "r-sc-steward", ["Production cost report"], 62, false),
  C("cde-plant", "Plant and Work Centre Code", "Operations", "r-ops-owner", "r-sc-steward", ["Inventory report", "Production yield report"], 82, true),
  C("cde-batch", "Batch / Lot Number", "Operations", "r-ops-owner", "r-sc-steward", ["Traceability report"], 64, false),
  C("cde-yield", "Production Yield and Scrap Rate", "Operations", "r-ops-owner", "r-sc-steward", ["Production yield report", "Management dashboard"], 40, false),
  C("cde-order", "Order Identifier", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Annual financial statements"], 84, true),
  C("cde-ccy", "Order Currency", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Annual financial statements"], 80, true),
  C("cde-tier", "Customer Tier", "Sales", "r-sales-owner", "r-sales-steward", ["Statutory accounts", "Board KPI pack"], 76, false),
  C("cde-prod", "Product Family", "Finance", "r-fin-owner", "r-fin-steward", ["Annual financial statements"], 82, true),
  C("cde-period-end", "Period-End Date", "Finance", "r-fin-owner", "r-fin-steward", ["Statutory accounts", "Annual financial statements"], 90, true),
];

/*
 * DQ rule library: 14 industry-neutral business rules across the standard dimensions, linked to CDEs and owned by
 * the CDE's business owner. Threshold = minimum pass %; target and acceptable follow from it (bandsFromMinimum).
 * Pass rates are the latest demo run. Technical rules below implement some of them at field and system level.
 */
const RULE = (id: string, name: string, dimension: DQRule["dimension"], check: string, threshold: number, passRate: number, links: [string, number?][], remediation: string): DQRule => {
  const b = bandsFromMinimum(threshold);
  const owner = CDES.find((c) => c.id === links[0]?.[0])?.ownerRoleId ?? null;
  return { id, kind: "business", name, dimension, check, threshold, target: b.target, acceptable: b.acceptable, passRate, links: links.map(([cdeId, t]) => ({ cdeId, tolerance: t ?? threshold })), remediation, ownerRoleId: owner };
};

/** Technical rule implementing a business rule: same dimension and bands, its own result, no CDE links of its own. */
const TECH = (id: string, implementsRuleId: string, name: string, systemId: string, field: string, expression: string, passRate: number, technicalOwnerRoleId: string, remediation: string): DQRule => {
  const biz = DQ_RULES.find((r) => r.id === implementsRuleId)!;
  return { id, kind: "technical", implementsRuleId, name, dimension: biz.dimension, check: `Implements "${biz.name}" in ${SYSTEMS.find((x) => x.id === systemId)?.name ?? systemId}.`, threshold: biz.threshold, target: biz.target, acceptable: biz.acceptable, passRate, links: [], remediation, systemId, field, expression, technicalOwnerRoleId };
};

const DQ_RULES: DQRule[] = [
  RULE("record_id_populated", "Record identifier populated", "Completeness", "Business identifier is present on every record.", 99.5, 99.9, [["cde-order"]], "Make the identifier mandatory at source and reject records without it at ingestion."),
  RULE("record_id_unique", "Record identifier unique", "Uniqueness", "Non-missing business identifiers are unique.", 99.5, 99.7, [["cde-order"]], "De-duplicate at ingestion and fix the source key generation."),
  RULE("amount_populated", "Amount populated", "Completeness", "Monetary amount is present.", 99.0, 99.4, [["cde-rev"]], "Backfill missing amounts from the system of record and add a completeness gate."),
  RULE("amount_non_negative", "Amount non-negative", "Validity", "Non-missing amount is zero or positive where negative values are not allowed.", 99.0, 99.8, [["cde-rev"]], "Correct sign conventions in the feed; reject invalid negative amounts at ingestion."),
  RULE("amount_outlier", "Amount outlier screen", "Reasonableness", "Interquartile-range fence (k = 1.5) on amounts. A screening heuristic, not a limit or a materiality test.", 99.5, 99.6, [["cde-rev"]], "Review flagged outliers with the data owner and document confirmed values."),
  RULE("currency_populated", "Currency populated", "Completeness", "Currency is present.", 99.0, 99.9, [["cde-ccy"]], "Make currency mandatory at source."),
  RULE("currency_domain", "Currency on approved list", "Validity", "Currency code is on the approved reference list.", 99.0, 99.6, [["cde-ccy"]], "Map non-standard codes to the reference list and block unknown codes."),
  RULE("grade_populated", "Classification grade populated", "Completeness", "Classification grade is present. \"Not graded\" is a valid value, not a blank.", 99.0, 99.3, [["cde-tier"]], "Grade the missing records or record \"not graded\" explicitly."),
  RULE("grade_domain", "Classification grade on approved scale", "Validity", "Classification grade is on the approved scale.", 98.0, 96.1, [["cde-tier", 95]], "Re-map legacy grades to the approved scale and restore the library tolerance."),
  RULE("legal_entity_domain", "Legal entity on group list", "Validity", "Legal entity uses the group legal-entity identifier list.", 100, 100, [["cde-entity"]], "Correct the entity mapping table and reprocess affected records."),
  RULE("product_domain", "Product family on glossary list", "Validity", "Product family is on the glossary list.", 100, 100, [["cde-prod"]], "Add missing glossary terms through the approval workflow or correct the product code."),
  RULE("party_on_master", "Party on master data", "Integrity", "Party identifier (customer, supplier or business partner) exists on the master data list. A blank is a fail.", 99.0, 99.3, [["cde-cust-acct"]], "Onboard missing parties to the master and align identifiers to the golden source."),
  RULE("data_on_time", "Data available by agreed cut-off", "Timeliness", "Lag from the as-of date to availability is within the agreed service level (an internal target, not an external deadline).", 98.0, 98.6, [["cde-period-end"]], "Fix the late feeds and add job monitoring so data lands by the cut-off."),
  RULE("as_of_date_populated", "As-of date populated", "Completeness", "As-of date is present.", 100, 100, [["cde-period-end"]], "Stamp the as-of date at extraction."),
  RULE("price_populated", "Unit price populated", "Completeness", "Every order line carries a unit price valid on the order date.", 99.5, 96.0, [["cde-price"]], "Reject order lines without a valid price at the pricing interface and backfill from the price list."),
  // Manufacturing data: the plant floor feeds stock, cost and traceability. Some are measured by technical rules, some still typed in by hand.
  RULE("material_unique", "One material number per item", "Uniqueness", "No two active material records describe the same item (same manufacturer part number and unit).", 99.5, 99.6, [["cde-material"]], "Merge duplicate materials in the master, move open orders and stock to the survivor, and block creation without a duplicate check."),
  RULE("bom_one_released", "One released BOM version per material and plant", "Consistency", "Each material has exactly one released bill-of-materials version per plant on any date.", 99.0, 99.1, [["cde-bom"]], "Engineering retires the superseded version; production planning re-explodes affected orders."),
  RULE("plant_on_list", "Plant and work centre on the plant list", "Validity", "Every production and stock record uses a plant and work centre code from the approved plant list.", 100, 100, [["cde-plant"]], "Correct the code on the record and add new work centres through the change process before use."),
  RULE("batch_on_movement", "Batch recorded on every goods movement", "Completeness", "Every goods movement of a batch-managed material carries a batch / lot number.", 99.9, 99.93, [["cde-batch"]], "Make the batch field mandatory on the scanner transaction and book the missing batches from the shift logs."),
  RULE("yield_in_range", "Yield and scrap add up", "Reasonableness", "Reported yield is between 0 and 100% and good quantity plus scrap equals the quantity started on each production order.", 98.0, 98.4, [["cde-yield"]], "Production supervisors correct the confirmations; the MES rejects confirmations where the quantities do not add up."),
  RULE("leadtime_unit_valid", "Lead time recorded in days", "Validity", "Supplier lead time is stored in days, using the UN/ECE Recommendation 20 code DAY.", 99.0, 91.0, [["cde-leadtime"]], "Convert week-based values, then restrict the unit field to the approved unit-of-measure list."),
];
// Net Revenue feeds the board KPI pack: its owner agreed a tighter target and acceptable level for this CDE.
Object.assign(DQ_RULES.find((r) => r.id === "amount_populated")!.links[0]!, { target: 99.9, acceptable: 99.5 });
// Lead time has no data owner yet; the Operations Data Owner, who owns the unit-of-measure standard, owns the rule.
DQ_RULES.find((r) => r.id === "leadtime_unit_valid")!.ownerRoleId = "r-ops-owner";

/* Technical rules: where each business rule runs. A business result is the weakest of its technical results. */
export const DQ_TECH_RULES: DQRule[] = [
  TECH("t_mdm_material_dupes", "material_unique", "Material master duplicate check", "s-mdm", "material.mpn, material.base_uom", "COUNT(*) = 1 per (mpn, base_uom) WHERE status = 'active'", 99.6, "r-custodian", "Run the duplicate match and merge in the hub."),
  TECH("t_mes_batch_notnull", "batch_on_movement", "MES goods movement has a batch", "s-mes", "goods_movement.batch_no", "batch_no IS NOT NULL WHERE material.batch_managed", 99.93, "r-custodian", "Make the batch mandatory on the scanner screen."),
  TECH("t_erp_order_id_notnull", "record_id_populated", "ERP order number not null", "s-erp", "sales_order.order_no", "sales_order.order_no IS NOT NULL", 99.9, "r-custodian", "Make the order number mandatory in the ERP order screen."),
  TECH("t_dwh_order_id_notnull", "record_id_populated", "Warehouse order key not null", "s-dwh", "fact_sales.order_key", "fact_sales.order_key IS NOT NULL", 100, "r-architect", "Reject rows without an order key in the load job."),
  TECH("t_erp_net_amount_notnull", "amount_populated", "ERP net amount not null", "s-erp", "sales_order_item.net_amount", "sales_order_item.net_amount IS NOT NULL", 99.4, "r-custodian", "Backfill missing amounts from the billing documents."),
  TECH("t_dwh_net_revenue_notnull", "amount_populated", "Warehouse net revenue not null", "s-dwh", "fact_sales.net_revenue", "fact_sales.net_revenue IS NOT NULL", 99.7, "r-architect", "Add a completeness gate to the sales load."),
  TECH("t_erp_currency_iso", "currency_domain", "ERP currency on ISO list", "s-erp", "sales_order.currency_code", "sales_order.currency_code IN (SELECT iso_code FROM ref_currency)", 99.6, "r-custodian", "Map non-ISO codes and block unknown codes at entry."),
  TECH("t_erp_customer_on_mdm", "party_on_master", "ERP customer exists in MDM", "s-erp", "sales_order.sold_to_id", "sales_order.sold_to_id IN (SELECT party_id FROM mdm_party)", 99.3, "r-custodian", "Onboard missing parties in the MDM hub before order release."),
  TECH("t_crm_account_on_mdm", "party_on_master", "CRM account linked to MDM", "s-crm", "account.mdm_party_id", "account.mdm_party_id IS NOT NULL AND account.mdm_party_id IN (SELECT party_id FROM mdm_party)", 99.4, "r-custodian", "Run the CRM to MDM match for unlinked accounts."),
  TECH("t_crm_tier_scale", "grade_domain", "CRM tier on approved scale", "s-crm", "account.customer_tier", "account.customer_tier IN ('A','B','C','Not graded')", 96.1, "r-custodian", "Re-map legacy tiers in CRM to the approved scale."),
  TECH("t_etl_sales_load_on_time", "data_on_time", "Sales load finished by cut-off", "s-etl", "job_run.finished_at", "job_run.finished_at <= as_of_date + 1 working day 06:00", 98.6, "r-architect", "Add alerting on late sales loads and move the job earlier."),
  TECH("t_dwh_freshness", "data_on_time", "Warehouse sales table fresh", "s-dwh", "fact_sales.loaded_at", "MAX(fact_sales.loaded_at) >= today 07:00", 99.0, "r-architect", "Rerun the load and check upstream dependencies."),
  TECH("t_erp_unit_price_notnull", "price_populated", "ERP unit price not null", "s-erp", "sales_order_item.unit_price", "sales_order_item.unit_price IS NOT NULL", 96.0, "r-custodian", "Stop the pricing feed from dropping lines without an effective date."),
  TECH("t_dwh_leadtime_uom_day", "leadtime_unit_valid", "Warehouse lead time unit is DAY", "s-dwh", "dim_supplier_item.lead_time_uom", "dim_supplier_item.lead_time_uom = 'DAY'", 91.0, "r-architect", "Convert week values in the load job and reject unknown units."),
];

const AI_DATASETS: AiDataset[] = [
  { id: "ai-eligibility-train", name: "Customer eligibility — training set v3", system: "Customer eligibility scoring model (high-risk use case)", ownerRoleId: "r-ai-lead", protectedAttribute: "Age band (synthetic)", privilegedRate: 0.78, unprivilegedRate: 0.54, rows: 4000, documented: true },
  { id: "ai-eligibility-test", name: "Customer eligibility — test set v1", system: "Customer eligibility scoring model", ownerRoleId: "r-ai-lead", protectedAttribute: "Age band (synthetic)", privilegedRate: 0.66, unprivilegedRate: 0.61, rows: 1200, documented: true },
];


/**
 * The demo's AI rules, brought to a mid-maturity state: most rules are owned, logged and reviewed this year.
 * The teaching gaps stay on purpose, one of each kind the page explains: meeting recordings (personal data
 * allowed, no approved tool, not logged, review overdue), employee records (no decision yet) and warehouse data
 * (no owner while the supply chain owner post is vacant).
 */
function demoAiRules(): AiRule[] {
  const recent = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const patch: Record<string, Partial<AiRule>> = {
    "air-supplier-contracts": { ownerRoleId: "r-ops-owner", reviewed: recent(60) },
    "air-product-specs": { logged: true },
    "air-warehouse": { conditions: "Stock levels and movements only; no supplier prices.", logged: true, reviewed: recent(75) },
  };
  return structuredClone(AI_RULES).map((r) => ({ ...r, ...(patch[r.id] ?? {}) }));
}

const DQ = (id: string, title: string, cdeId: string, report: string, severity: DQIssue["severity"], stage: DQIssue["stage"], owner: string | null, openedDays: number, slaDays: number, rootCause: string, remediation: string): DQIssue => ({
  id, title, cdeId, report, severity, stage, ownerRoleId: owner, opened: d(openedDays), slaDue: due(openedDays + slaDays), rootCause, rootCauseKind: "unknown", remediation,
  history: [{ at: d(openedDays), stage: "Logged", note: "Issue logged by DQ monitoring" }, ...(stage !== "Logged" ? [{ at: d(openedDays + 0.5), stage, note: `Moved to ${stage}` }] : [])],
});

/** Resolution SLA by severity, in days. */
export const SLA_DAYS: Record<DQIssue["severity"], number> = { critical: 5, high: 10, medium: 15, low: 20 };

/** Historical closed issue: walks the lifecycle and closes `closeAfter` days after opening. */
const CL = (id: string, title: string, cdeId: string, report: string, severity: DQIssue["severity"], owner: string, openedDays: number, closeAfter: number, rootCause: string, remediation: string): DQIssue => ({
  ...DQ(id, title, cdeId, report, severity, "Closed", owner, openedDays, SLA_DAYS[severity], rootCause, remediation),
  history: [
    { at: d(openedDays), stage: "Logged", note: "Issue logged by DQ monitoring" },
    { at: d(openedDays + 1), stage: "Assigned", note: "Assigned to data owner" },
    { at: d(openedDays + Math.floor(closeAfter / 2)), stage: "Remediation", note: "Fix in progress" },
    { at: d(openedDays + closeAfter), stage: "Closed", note: "Fix verified and issue closed" },
  ],
});

const HISTORICAL_ISSUES: DQIssue[] = [
  CL("DQ-1020", "Duplicate SKUs after product master migration", "cde-stock", "Inventory report", "high", "r-sales-owner", -170, 14, "Legacy item codes loaded alongside new codes", "De-duplicated item master; added uniqueness rule"),
  CL("DQ-1021", "Supplier invoices posted to wrong cost centre", "cde-gl", "Annual financial statements", "medium", "r-fin-owner", -159, 9, "Default cost centre on new supplier records", "Made cost centre mandatory at supplier onboarding"),
  CL("DQ-1022", "Price list effective dates overlapping", "cde-price", "Statutory accounts", "high", "r-sales-owner", -148, 12, "Manual price uploads without validity check", "Added overlap check to price upload"),
  CL("DQ-1023", "Purchase orders missing delivery dates", "cde-po", "Inventory report", "medium", "r-hodg", -137, 7, "Optional field in procurement portal", "Made delivery date mandatory"),
  CL("DQ-1024", "Customer accounts without payment terms", "cde-cust-acct", "Statutory accounts", "medium", "r-sales-owner", -126, 10, "Bulk import skipped terms column", "Backfilled terms; import template fixed"),
  CL("DQ-1025", "Stock counts not posted for regional warehouse", "cde-stock", "Inventory report", "critical", "r-hodg", -116, 6, "Handheld scanner sync failed", "Restored sync; added daily completeness alert"),
  CL("DQ-1026", "Lead times stale for top suppliers", "cde-leadtime", "Supplier scorecard", "medium", "r-hodg", -105, 15, "No periodic supplier data review", "Quarterly supplier data attestation introduced"),
  CL("DQ-1027", "Revenue booked to wrong legal entity", "cde-entity", "Annual financial statements", "high", "r-fin-owner", -94, 11, "Intercompany mapping outdated after reorganisation", "Mapping table updated and certified"),
  CL("DQ-1028", "Forecast loaded twice for one product family", "cde-forecast", "Statutory accounts", "low", "r-sales-owner", -83, 5, "Batch job rerun without idempotency", "Made load idempotent"),
  CL("DQ-1029", "Ship-to country blank on export orders", "cde-ctry", "Board KPI pack", "medium", "r-sales-owner", -72, 8, "Web shop checkout skipped address validation", "Address validation enforced at checkout"),
  CL("DQ-1030", "Customer segment codes outside reference list", "cde-seg", "Annual financial statements", "low", "r-sales-owner", -61, 13, "Sales reps entering free-text segments", "Replaced free text with picklist"),
  CL("DQ-1031", "Returns not netted in weekly revenue", "cde-rev", "Management dashboard", "high", "r-sales-owner", -50, 18, "Returns feed delayed by one cycle", "Aligned feed schedule; added reconciliation"),
  CL("DQ-1032", "Provision ageing buckets misaligned", "cde-provision", "Annual financial statements", "medium", "r-fin-owner", -40, 20, "Ageing calculated from invoice vs due date", "Standardised on due date"),
  CL("DQ-1033", "Unit price precision truncated in BI extract", "cde-price", "Management dashboard", "low", "r-sales-owner", -30, 7, "Extract column defined with 2 decimals", "Widened column to 4 decimals"),
];

const DQ_ISSUES: DQIssue[] = [
  { ...DQ("DQ-1041", "Null unit prices on 4% of order lines", "cde-price", "Statutory accounts", "critical", "Remediation", "r-sales-owner", -4, 3, "Upstream pricing feed drops records with a missing effective date", "Backfill effective dates; add completeness rule at ingestion"), ruleIds: ["price_populated"] },
  DQ("DQ-1042", "Inventory on hand double-counts goods in transit", "cde-stock", "Inventory report", "high", "Triage", null, -2, 5, "Warehouse mapping table not updated after a policy change", "Update reference table; recheck the last 3 stock counts"),
  { ...DQ("DQ-1043", "Duplicate customer account numbers across order systems", "cde-cust-acct", "Statutory accounts", "medium", "Assigned", "r-sales-owner", -6, 10, "No golden source for customer accounts", "Implement match & merge in MDM"), ruleIds: ["party_on_master"] },
  DQ("DQ-1044", "Net revenue differs between Finance and Sales extracts", "cde-rev", "Management dashboard", "high", "Validation", "r-sales-owner", -7, 10, "Divergent definitions of returns netting", "Agree single definition; certify CDE"),
  DQ("DQ-1045", "GL balances not matched for subsidiary entity", "cde-gl", "Annual financial statements", "medium", "Closed", "r-fin-owner", -20, 7, "Late manual journal", "Automated matching control added"),
  DQ("DQ-1046", "Customer segment missing for new SME clients", "cde-seg", "Annual financial statements", "high", "Logged", null, 0, 5, "Onboarding form lacks mandatory field", "Make field mandatory; backfill"),
  DQ("DQ-1047", "Demand forecast values outside model range", "cde-forecast", "Statutory accounts", "medium", "Remediation", "r-sales-owner", -8, 10, "Model recalibration not propagated", "Deploy recalibrated parameters"),
  DQ("DQ-1048", "Purchase order values stale", "cde-po", "Inventory report", "high", "Assigned", "r-hodg", -5, 5, "Parameter refresh job failed silently", "Add job monitoring and alerting"),
  DQ("DQ-1049", "Legal entity mapping incorrect for branch", "cde-entity", "Annual financial statements", "low", "Closed", "r-fin-owner", -25, 15, "Branch code reused", "Mapping table corrected"),
  { ...DQ("DQ-1050", "Supplier lead time recorded in the wrong unit", "cde-leadtime", "Supplier scorecard", "critical", "Triage", null, -3, 3, "Unit of measure ambiguous (days vs weeks)", "Clarify the unit standard"), ruleIds: ["leadtime_unit_valid"] },
  DQ("DQ-1051", "Ship-to country defaults to billing country", "cde-ctry", "Board KPI pack", "medium", "Validation", "r-sales-owner", -9, 10, "Fallback logic in ETL", "Source ship-to country from the order system"),
  DQ("DQ-1052", "Bad debt provision categories inconsistent", "cde-provision", "Annual financial statements", "high", "Remediation", "r-fin-owner", -7, 7, "Ageing logic differs across business units", "Harmonise ageing rules"),
];

const CONTROLS: Control[] = [
  { id: "c1", name: "CDE ownership completeness check", type: "detective", frequency: "Monthly", ownerRoleId: "r-hodg", linkedProcessId: "p-cde-cert" },
  { id: "c2", name: "Mandatory DQ rules at ingestion", type: "preventive", frequency: "Continuous", ownerRoleId: "r-custodian", linkedProcessId: "p-onboard" },
  { id: "c3", name: "Pre-publication DQ gate for statutory reports", type: "preventive", frequency: "Quarterly", ownerRoleId: "r-compliance-lead", linkedProcessId: "p-dq" },
  { id: "c4", name: "Lineage attestation review", type: "detective", frequency: "Semi-annual", ownerRoleId: "r-coo", linkedProcessId: "p-lineage" },
  { id: "c5", name: "Glossary term four-eyes approval", type: "preventive", frequency: "Per change", ownerRoleId: "r-hodg", linkedProcessId: "p-glossary" },
  { id: "c6", name: "DQ issue SLA monitoring", type: "detective", frequency: "Weekly", ownerRoleId: "r-dq-lead", linkedProcessId: "p-dq" },
  { id: "c7", name: "Policy exception register review", type: "detective", frequency: "Quarterly", ownerRoleId: "r-cdo", linkedProcessId: "p-policy" },
  { id: "c8", name: "Source onboarding checklist (data impact of change)", type: "preventive", frequency: "Per onboarding", ownerRoleId: "r-architect", linkedProcessId: "p-onboard" },
  { id: "c9", name: "Data availability vs agreed cut-off", type: "detective", frequency: "Daily", ownerRoleId: "r-custodian", linkedProcessId: "p-dq" },
  { id: "c10", name: "Ownership matrix consistency check", type: "detective", frequency: "Monthly", ownerRoleId: "r-hodg", linkedProcessId: "p-cde-cert" },
  { id: "c11", name: "Training-data bias screen (heuristic)", type: "detective", frequency: "Per model release", ownerRoleId: "r-ai-lead", linkedProcessId: "p-onboard" },
  { id: "c12", name: "DQ remediation tracked to closure", type: "corrective", frequency: "Per issue", ownerRoleId: "r-dq-lead", linkedProcessId: "p-dq" },
  { id: "c13", name: "Semi-annual access recertification", type: "detective", frequency: "Semi-annual", ownerRoleId: "r-custodian", linkedProcessId: "p-access" },
  { id: "c14", name: "Golden-record duplicate and match review", type: "detective", frequency: "Monthly", ownerRoleId: "r-sc-steward", linkedProcessId: "p-mdm" },
  { id: "c15", name: "Board reports only from certified datasets", type: "preventive", frequency: "Per release", ownerRoleId: "r-compliance-lead", linkedProcessId: "p-report-cert" },
  { id: "c16", name: "Disposal evidence against retention schedule", type: "detective", frequency: "Quarterly", ownerRoleId: "r-custodian", linkedProcessId: "p-retention" },
  { id: "c17", name: "Datasheet and bias record before model training", type: "preventive", frequency: "Per dataset", ownerRoleId: "r-ai-lead", linkedProcessId: "p-ai-data" },
  structuredClone(AI_CONTROL),
];

const KPIS: Kpi[] = [
  { id: "k1", ownerRoleId: "r-hodg", name: "% CDEs with named owner", formula: "CDEs with owner / total CDEs", target: 100, current: 0, unit: "%", direction: "higher", metric: "cde_owned", history: [70, 75, 78, 80, 82, 85] },
  { id: "k2", ownerRoleId: "r-hodg", name: "% CDEs certified", formula: "Certified CDEs / total CDEs", target: 80, current: 0, unit: "%", direction: "higher", metric: "cde_certified", history: [35, 40, 45, 48, 52, 55] },
  { id: "k3", ownerRoleId: "r-dq-lead", name: "DQ issues closed within SLA", formula: "Issues closed on time / closed issues", target: 90, current: 72, unit: "%", direction: "higher", metric: "dq_sla_closure", history: [60, 64, 70, 68, 71, 72] },
  { id: "k4", ownerRoleId: "r-custodian", name: "Lineage coverage of critical CDEs", formula: "Average lineage coverage of all critical data elements", target: 85, current: 0, unit: "%", direction: "higher", metric: "lineage", history: [58, 62, 65, 68, 70, 72] },
  { id: "k5", ownerRoleId: "r-dq-lead", name: "Avg issue resolution time", formula: "Mean days from Logged to Closed", target: 10, current: 14.5, unit: "days", direction: "lower", metric: "dq_avg_resolution", history: [21, 19, 18, 16, 15, 14.5] },
  { id: "k6", ownerRoleId: "r-fin-steward", name: "Approved glossary terms", formula: "Count of glossary terms in Approved status", target: 20, current: 0, unit: "terms", direction: "higher", metric: "terms_approved", history: [4, 5, 6, 8, 9, 10] },
  { id: "k7", ownerRoleId: "r-dq-lead", name: "Open critical DQ issues", formula: "Count of open issues with critical severity", target: 0, current: 0, unit: "issues", direction: "lower", metric: "open_critical_dq", history: [5, 4, 4, 3, 3, 2] },
  { id: "k8", ownerRoleId: "r-hodg", name: K8.name, formula: K8.formula, target: 100, current: 0, unit: "%", direction: "higher", metric: "steward_util", history: [...K8.history] },
  { id: "k9", ownerRoleId: "r-dq-lead", name: "% CDEs covered by a DQ rule", formula: "CDEs linked to at least one DQ rule / total CDEs", target: 100, current: 0, unit: "%", direction: "higher", metric: "cde_rule_coverage", history: [12, 16, 20, 24, 28, 30] },
  { id: "k10", ownerRoleId: "r-fin-steward", name: "% CDEs linked to an approved term", formula: "CDEs implementing an approved glossary term / total CDEs", target: 90, current: 0, unit: "%", direction: "higher", metric: "cde_term_linked", history: [20, 24, 28, 32, 36, 40] },
  { id: "k11", ownerRoleId: "r-custodian", name: "% data flows with a reconciliation control", formula: "Controlled flows / documented flows", target: 100, current: 0, unit: "%", direction: "higher", metric: "flows_controlled", history: [25, 30, 33, 38, 42, 42] },
  { id: "k12", ownerRoleId: "r-cdo", name: "% mission outputs approved", formula: "Approved outputs / outputs in the register", target: 80, current: 0, unit: "%", direction: "higher", metric: "artefacts_approved", history: [18, 22, 26, 29, 32, 34] },
  { ...structuredClone(AI_KPI), ownerRoleId: "r-ai-lead" },
];

/**
 * Brings a model saved by an older version up to the current schema.
 * Versions before 2.0 carried a different demo organisation, so the demo content is refreshed;
 * assessment answers and targets are kept for the questions and domains that still exist.
 */

function mapLegacyTargets(old: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!old) return out;
  for (const mission of MISSIONS) {
    if (typeof old[mission.id] === "number") { out[mission.id] = old[mission.id]!; continue; }
    const vals = KNOWLEDGE_AREAS.filter((a) => a.missionId === mission.id).flatMap((a) => a.domains).map((d) => old[d]).filter((n): n is number => typeof n === "number");
    if (vals.length) out[mission.id] = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }
  return out;
}

/**
 * AI data rules were added without a schema bump. A saved model without them gets the demo rules (plus their
 * measure and review control) if it is the demo, or an empty list if it is the person's own.
 */
function withAiRules(old: ModelState): ModelState {
  let next = old;
  if (!Array.isArray(old.aiRules)) {
    if (old.kind === "own") next = { ...old, aiRules: [] };
    else {
      next = {
        ...old,
        aiRules: structuredClone(AI_RULES),
        aiTools: structuredClone(AI_TOOLS),
        kpis: [...(old.kpis ?? [])],
        controls: [...(old.controls ?? [])],
      };
      addAiRulesTracking(next);
    }
  }
  return normalizeModel(next);
}

/**
 * Saved demos on the current schema pick up content added later: the master and reference
 * data registers with the roles and CDEs they use, and live metrics for KPIs that had none.
 * A person's own model is never touched.
 */
export function withDemoAdditions(old: ModelState): ModelState {
  if (old.kind === "own") return old;
  const seed = createSeed();
  let next = old;
  if (old.masterEntities === undefined && old.codeLists === undefined && old.processingActivities === undefined) {
    const have = (list: { id: string }[] | undefined, id: string) => (list ?? []).some((x) => x.id === id);
    next = {
      ...next,
      masterEntities: seed.masterEntities ?? [],
      codeLists: seed.codeLists ?? [],
      processingActivities: seed.processingActivities ?? [],
      roles: [...(next.roles ?? []), ...seed.roles.filter((r) => !have(next.roles, r.id))],
      cdes: [...(next.cdes ?? []), ...seed.cdes.filter((c) => !have(next.cdes, c.id))],
      dqRules: [...(next.dqRules ?? []), ...seed.dqRules.filter((r) => !have(next.dqRules, r.id))],
    };
  }
  if (old.retentionRules === undefined && old.reports === undefined) {
    next = { ...next, retentionRules: seed.retentionRules ?? [], reports: seed.reports ?? [], flows: (next.flows ?? []).map((f) => (f.contract ? f : { ...f, ...(seed.flows.find((s) => s.id === f.id && s.from === f.from && s.to === f.to)?.contract ? { contract: seed.flows.find((s) => s.id === f.id)!.contract! } : {}) })) };
  }
  // The seeded closes got varied quality per data element (evening E3): saved demos whose seeded closes are flat or have none pick it up.
  const seeded = (next.periods ?? []).filter((p) => SEED_BACK[p.id] !== undefined);
  if (seeded.length && new Set(seeded.map((p) => JSON.stringify(p.cdeQuality ?? null))).size === 1) {
    const now = snapshotNow(next, "").cdeQuality;
    next = { ...next, periods: (next.periods ?? []).map((p) => { const b = SEED_BACK[p.id]; const q = b === undefined ? undefined : seedCdeQuality(now, b); return q ? { ...p, cdeQuality: q } : p; }) };
  }
  // Measures got an owner (evening E1): a saved demo whose measures have none picks up the seeded owners.
  if (!old.example && (next.kpis ?? []).length && (next.kpis ?? []).every((k) => k.ownerRoleId === undefined)) {
    next = { ...next, kpis: next.kpis.map((k) => { const s = seed.kpis.find((x) => x.id === k.id); return s?.ownerRoleId && next.roles.some((r) => r.id === s.ownerRoleId) ? { ...k, ownerRoleId: s.ownerRoleId } : k; }) };
  }
  if (old.policyExceptions === undefined && !old.example) next = { ...next, policyExceptions: seed.policyExceptions ?? [] };
  // The NIS2 incident register (N2): a saved demo gets the seeded incidents, a saved example or own model starts with none.
  if (old.nis2Incidents === undefined && !old.example) next = { ...next, nis2Incidents: seed.nis2Incidents ?? [] };
  // NIS2 Article 21 answers (N1): a saved demo whose systems have none picks up the seeded answers for the same system.
  if (!old.example) {
    const patchFor = (s: DataSystem): Record<string, unknown> | null => {
      const sd = seed.systems.find((x) => x.id === s.id && x.name === s.name);
      if (!sd) return null;
      const p: Record<string, unknown> = {};
      if (!NIS2_MEASURES.some((k) => s[k.field] !== undefined)) for (const k of NIS2_MEASURES) if (sd[k.field] !== undefined) p[k.field] = sd[k.field];
      if (s.suppliers === undefined && sd.suppliers) p["suppliers"] = structuredClone(sd.suppliers);
      return Object.keys(p).length ? p : null;
    };
    if ((next.systems ?? []).some((s) => patchFor(s))) next = { ...next, systems: next.systems.map((s) => { const p = patchFor(s); return p ? { ...s, ...p } : s; }) };
  }
  if (old.documents === undefined && old.auditLog === undefined && old.periods === undefined) {
    next = { ...next, documents: seed.documents ?? [], auditLog: seed.auditLog ?? [], periods: seed.periods ?? [] };
  }
  if (![...(next.dqRules ?? []), ...(next.dqIssues ?? [])].some((x) => x.costPerMonth !== undefined)) {
    const costed = structuredClone({ dqRules: next.dqRules ?? [], dqIssues: next.dqIssues ?? [] }) as ModelState;
    applyDemoCosts(costed);
    next = { ...next, dqRules: costed.dqRules, dqIssues: costed.dqIssues };
  }
  if (!(next.controls ?? []).some((c) => c.lastTested !== undefined)) {
    const tested = { controls: structuredClone(next.controls ?? []) };
    applyDemoControlTests(tested);
    next = { ...next, controls: tested.controls };
  }
  if (!(next.systems ?? []).some((x) => x.id === "s-mes") && !(next.flows ?? []).some((f) => f.id === "f14")) {
    const haveSys = new Set((next.systems ?? []).map((x) => x.id));
    const haveFlow = new Set((next.flows ?? []).map((f) => f.id));
    const haveCde = new Set((next.cdes ?? []).map((c) => c.id));
    next = {
      ...next,
      systems: [...(next.systems ?? []), ...TRACE_SYSTEMS.filter((x) => !haveSys.has(x.id)).map((x) => structuredClone(x))],
      flows: [...(next.flows ?? []), ...TRACE_FLOWS().filter((f) => !haveFlow.has(f.id) && f.cdeIds.every((id) => haveCde.has(id)))],
    };
  }
  if ((next.kpis ?? []).some((k) => !k.metric && seed.kpis.some((s) => s.id === k.id && s.metric && s.name === k.name)))
    next = { ...next, kpis: next.kpis.map((k) => (!k.metric ? (seed.kpis.find((s) => s.id === k.id && s.metric && s.name === k.name) ?? k) : k)) };
  return next;
}

const LEGACY_KPI_NAMES: Record<string, Partial<Kpi> & { name: string; formula: string }> = {
  // The old measure showed 100 minus availability as "utilisation", which read green while a steward had too little time.
  "Steward capacity utilisation": { ...K8, history: [...K8.history], target: 100, direction: "higher" },
  "% knowledge-area artefacts approved": { name: "% mission outputs approved", formula: "Approved outputs / outputs in the register" },
};

/** Renames KPIs whose default wording changed; a name the person edited is left alone. */
export function renameLegacyKpis(m: ModelState): ModelState {
  if (!Array.isArray(m.kpis) || !m.kpis.some((k) => k.name in LEGACY_KPI_NAMES)) return m;
  // Closed periods recorded the old steward figure on the opposite scale: drop those points so the trend uses the new history.
  const flipped = new Set(m.kpis.filter((k) => k.name === "Steward capacity utilisation").map((k) => k.id));
  const periods = flipped.size && Array.isArray(m.periods)
    ? { periods: m.periods.map((p) => ({ ...p, kpis: Object.fromEntries(Object.entries(p.kpis ?? {}).filter(([id]) => !flipped.has(id))) })) }
    : {};
  return { ...m, ...periods, kpis: m.kpis.map((k) => (k.name in LEGACY_KPI_NAMES ? { ...k, ...LEGACY_KPI_NAMES[k.name]! } : k)) };
}

/** Saved copies of the finished example from before it carried its mark. */
const markExample = (m: ModelState): ModelState =>
  m.kind === "own" && !m.example && m.orgName === "Nordvik Components" ? { ...m, example: "nordvik" } : m;

export function upgradeModel(old: ModelState): ModelState {
  old = markExample(renameLegacyKpis(old));
  if (old.schemaVersion === SCHEMA_VERSION) return withAiRules(withDemoAdditions(old));
  // A person's own model never receives demo records: keep everything they have and fill only
  // missing fields from the empty model.
  if (old.kind === "own") {
    const blank = createBlankModel();
    return normalizeModel({ ...blank, ...old, kind: "own", schemaVersion: SCHEMA_VERSION, questions: blank.questions, aiRules: Array.isArray(old.aiRules) ? old.aiRules : [], aiTools: Array.isArray(old.aiTools) ? old.aiTools : [] });
  }
  const seed = createSeed();
  if (!Array.isArray(old.aiRules)) old = { ...old, aiRules: seed.aiRules };
  const mergeById = <T extends { id: string }>(cur: T[] | undefined, extra: T[]) =>
    [...(cur ?? []), ...extra.filter((x) => !(cur ?? []).some((o) => o.id === x.id))];
  // Versions before 2.0 used a different demo organisation: refresh content, keep matching answers and targets.
  const keepEdits = old.schemaVersion === "govos/2.0" || old.schemaVersion === "govos/2.1" || old.schemaVersion === "govos/2.2";
  const mappedAnswers = { ...seed.answers, ...mapLegacyAnswers(old.answers), ...Object.fromEntries(Object.entries(old.answers ?? {}).filter(([k]) => k in seed.answers)) };
  const mappedTargets = { ...seed.targets, ...mapLegacyTargets(old.targets) };
  const base: ModelState = keepEdits
    ? { ...seed, ...old, questions: seed.questions, roles: old.roles ?? seed.roles, answers: mappedAnswers, targets: mappedTargets }
    : {
      ...seed,
      answers: mappedAnswers,
      targets: mappedTargets,
    };
  return normalizeModel({
    ...base,
    schemaVersion: SCHEMA_VERSION,
    questions: seed.questions,
    answers: mappedAnswers,
    targets: mappedTargets,
    roles: mergeById(base.roles, seed.roles),
    processes: mergeById(base.processes, seed.processes),
    raci: { ...Object.fromEntries(seed.processes.filter((p) => !(base.processes ?? []).some((o) => o.id === p.id)).map((p) => [p.id, seed.raci[p.id] ?? {}])), ...base.raci },
    controls: mergeById(base.controls, seed.controls),
    decisionRights: mergeById(base.decisionRights, seed.decisionRights),
    kpis: [...(base.kpis ?? []).map((k) => seed.kpis.find((s) => s.id === k.id && s.metric && !k.metric) ?? k), ...seed.kpis.filter((k) => !(base.kpis ?? []).some((o) => o.id === k.id))],
    artefacts: { ...seed.artefacts, ...(base.artefacts ?? {}) },
    activityStatus: { ...seed.activityStatus, ...(base.activityStatus ?? {}) },
    areaMetricValues: { ...seed.areaMetricValues, ...(base.areaMetricValues ?? {}) },
    orgModel: base.orgModel ?? seed.orgModel,
    commsPlan: base.commsPlan?.length ? base.commsPlan : seed.commsPlan,
    adoption: { ...seed.adoption, ...(base.adoption ?? {}) },
    ethicsReviews: base.ethicsReviews?.length ? base.ethicsReviews : seed.ethicsReviews,
    terms: base.terms ?? seed.terms,
    systems: base.systems ?? seed.systems,
    flows: base.flows ?? seed.flows,
    diagnosticNotes: { ...(seed.diagnosticNotes ?? {}), ...(base.diagnosticNotes ?? {}) },
    diagnosticConfidence: { ...(seed.diagnosticConfidence ?? {}), ...(base.diagnosticConfidence ?? {}) },
    diagnosticMode: base.diagnosticMode ?? "full",
    ...(Array.isArray(base.aiTools) ? { aiTools: base.aiTools } : {}),
  });
}

/** The demo processes; the empty model starts without them, the Nordvik example adds them. */
export const SEED_PROCESSES: Process[] = [
  { id: "p-glossary", name: "Glossary term approval", description: "Define, review and approve business terms.", regulatory: false },
  { id: "p-dq", name: "DQ issue resolution", description: "Triage, remediate and close data quality issues.", regulatory: true },
  { id: "p-cde-cert", name: "CDE certification", description: "Certify definition, quality and lineage of critical data elements.", regulatory: true },
  { id: "p-lineage", name: "Lineage attestation", description: "Owners attest end-to-end lineage of critical CDEs.", regulatory: true },
  { id: "p-policy", name: "Policy exception", description: "Request and approve deviations from data policy.", regulatory: false },
  { id: "p-onboard", name: "New source onboarding", description: "Govern onboarding of new source systems.", regulatory: true },
  { id: "p-access", name: "Access recertification", description: "Owners review and recertify who can access Confidential and Restricted data.", regulatory: true },
  { id: "p-mdm", name: "Master data change request", description: "Create, merge or retire golden records and reference code values.", regulatory: false },
  { id: "p-report-cert", name: "Dataset & report certification", description: "Certify warehouse datasets and the reports built on them for decision-making.", regulatory: true },
  { id: "p-retention", name: "Retention & disposal", description: "Apply the retention schedule and evidence disposal or legal hold.", regulatory: true },
  { id: "p-ai-data", name: "AI dataset approval", description: "Approve datasets for training and use by AI systems after documentation and bias examination.", regulatory: true },
];

export function createSeed(): ModelState {
  const answers: Record<string, number> = {
    "d-dispute": 3, "d-owner": 2, "d-rights": 2,
    "d-quality": 3, "d-issue": 3, "d-certify": 2,
    "d-glossary": 3, "d-lineage": 2, "d-meta": 2,
    "d-access": 3, "d-ethics": 2, "d-ai": 2,
    "d-master": 2, "d-restore": 2, "d-integrate": 2,
    "d-sponsor": 2, "d-comms": 2, "d-measure": 1,
  };
  const targets: Record<string, number> = Object.fromEntries(MISSIONS.map((x) => [x.id, 4]));
  // Deep copy so callers can mutate a seed without touching the shared demo constants.
  const seed: ModelState = structuredClone({
    schemaVersion: SCHEMA_VERSION,
    version: 1,
    orgName: "Halvard Group",
    officeName: "Enterprise Data Office",
    bodies: [
      { id: "b-council", name: "Data Governance Council", type: "council", description: "Executive decision body chaired by the CDO: approves policy and standards, sets priorities and resolves escalations.", members: 9, cadence: "Monthly" },
      { id: "b-cdo", name: "Enterprise Data Office (CDO Office)", type: "cdo_office", description: "Data governance office: runs the framework, maintains policy, standards, glossary and metadata, and coordinates stewardship.", parentId: "b-council", members: 12, cadence: "Weekly" },
      { id: "b-owners", name: "Domain Data Owners", type: "domain_owner", description: "Senior business owners accountable for their domain's data: definitions, quality tolerances, access and remediation priorities.", parentId: "b-cdo", members: 5, cadence: "Bi-weekly" },
      { id: "b-stewards", name: "Data Stewards", type: "steward", description: "Business data stewards: day-to-day care of definitions, DQ rules, issue root cause and lineage evidence.", parentId: "b-owners", members: 8, cadence: "Weekly" },
      { id: "b-custodians", name: "Data Custodians (IT / Data Platform)", type: "custodian", description: "Technical stewardship and custody of platforms, pipelines, access controls and technical lineage. Accountability stays with the business owner.", parentId: "b-cdo", members: 6, cadence: "Weekly" },
      { id: "b-dq", name: "DQ Centre of Excellence", type: "dq_team", description: "DQ rule library, profiling, monitoring and issue management.", parentId: "b-cdo", members: 4, cadence: "Weekly" },
    ],
    roles: ROLES,
    processes: SEED_PROCESSES,
    raci: {
      "p-glossary": { "r-hodg": "A", "r-fin-steward": "R", "r-sales-steward": "C", "r-architect": "C", "r-cdo": "I" },
      "p-dq": { "r-dq-lead": "A", "r-fin-steward": "R", "r-custodian": "R", "r-compliance-lead": "C", "r-fin-owner": "I" },
      "p-cde-cert": { "r-fin-owner": "A", "r-sales-owner": "A", "r-sales-steward": "R", "r-compliance-lead": "C", "r-hodg": "I" },
      "p-lineage": { "r-sc-owner": "R", "r-hodg": "A", "r-custodian": "C", "r-architect": "C", "r-coo": "I" },
      "p-policy": { "r-hodg": "R", "r-cdo": "C", "r-coo": "C", "r-ai-lead": "I" },
      "p-onboard": { "r-hodg": "A", "r-architect": "R", "r-custodian": "R", "r-dq-lead": "C", "r-sales-owner": "I" },
      "p-access": { "r-sales-owner": "A", "r-custodian": "R", "r-compliance-lead": "C", "r-hodg": "I" },
      "p-mdm": { "r-cust-owner": "A", "r-hodg": "A", "r-sc-steward": "R", "r-architect": "C", "r-dq-lead": "I" },
      "p-report-cert": { "r-fin-owner": "A", "r-custodian": "R", "r-fin-steward": "R", "r-dq-lead": "C", "r-cdo": "I" },
      "p-retention": { "r-hodg": "A", "r-custodian": "R", "r-compliance-lead": "C", "r-fin-owner": "I" },
      "p-ai-data": { "r-ai-lead": "A", "r-sales-steward": "R", "r-compliance-lead": "C", "r-cdo": "I" },
    },
    decisionRights: [
      { id: "dr1", decision: "Approve new CDE definition", ownerRoleId: "r-hodg", escalationRoleId: "r-cdo", threshold: "Any critical CDE" },
      { id: "dr2", decision: "Accept DQ threshold breach for publication", ownerRoleId: "r-compliance-lead", escalationRoleId: "r-coo", threshold: "> 1% records or material value" },
      { id: "dr3", decision: "Grant policy exception", ownerRoleId: "r-cdo", escalationRoleId: "r-coo", threshold: "Duration > 90 days" },
      { id: "dr4", decision: "Resolve cross-domain ownership dispute", ownerRoleId: "r-hodg", escalationRoleId: "r-cdo", threshold: "Not settled within 5 days" },
      { id: "dr5", decision: "Approve new source go-live", ownerRoleId: "r-hodg", escalationRoleId: "r-cdo", threshold: "Feeds any external or statutory report" },
      { id: "dr6", decision: "Sign annual data quality attestation", ownerRoleId: "r-coo", escalationRoleId: "r-cdo", threshold: "Annual / material change" },
      { id: "dr7", decision: "Grant access to Restricted data", ownerRoleId: "r-fin-owner", escalationRoleId: "r-cdo", threshold: "Any Restricted dataset" },
      { id: "dr8", decision: "Change match / survivorship rules", ownerRoleId: "r-cust-owner", escalationRoleId: "r-hodg", threshold: "Affects > 1,000 golden records" },
      { id: "dr9", decision: "Approve dataset for a high-risk AI system", ownerRoleId: "r-ai-lead", escalationRoleId: "r-cdo", threshold: "High-risk AI use" },
      { id: "dr10", decision: "Extend retention or apply legal hold", ownerRoleId: "r-compliance-lead", escalationRoleId: "r-coo", threshold: "Beyond schedule / litigation" },
    ],
    workflows: WORKFLOWS,
    controls: CONTROLS,
    kpis: KPIS,
    cdes: CDES,
    questions: QUESTIONS,
    answers,
    targets,
    runs: [],
    dqIssues: [...DQ_ISSUES, ...HISTORICAL_ISSUES],
    dqRules: [...DQ_RULES, ...DQ_TECH_RULES],
    aiDatasets: AI_DATASETS,
    aiRules: demoAiRules(),
    aiTools: structuredClone(AI_TOOLS),
    terms: structuredClone(TERMS),
    systems: structuredClone(SYSTEMS),
    flows: withSeedContracts(structuredClone(FLOWS)),
    masterEntities: seedMasterEntities(),
    retentionRules: seedRetentionRules(),
    policyExceptions: seedPolicyExceptions(),
    nis2Incidents: seedNis2Incidents(),
    reports: seedReports(CDES),
    codeLists: seedCodeLists(),
    processingActivities: seedProcessingActivities(),
    artefacts: { ...ARTEFACTS, ...EXTRA_ARTEFACTS },
    orgModel: "federated",
    activityStatus: { ...ACTIVITY_STATUS },
    delivery: seedDelivery(),
    areaMetricValues: { ...AREA_METRIC_VALUES },
    commsPlan: structuredClone(COMMS_PLAN),
    adoption: { ...ADOPTION_SEED },
    ethicsReviews: structuredClone(ETHICS_REVIEWS),
    diagnosticNotes: {},
    diagnosticConfidence: { "d-dispute": "high", "d-quality": "medium", "d-ethics": "medium", "d-measure": "low" },
    diagnosticMode: "full",
  });
  syncLineage(seed);
  alignKpiHistory(seed);
  applyDemoCosts(seed);
  applyDemoControlTests(seed);
  seed.documents = seedDocuments();
  seed.auditLog = seedAuditLog(seed);
  seed.periods = seedPeriods(seed);
  seed.runs = [demoStressRun(seed)];
  return seed;
}

/**
 * One stress-test the demo company ran three weeks ago: null unit prices three days before a statutory
 * filing (the same break as DQ-1041). Played against the demo model itself, so the result matches today's gaps.
 */
function demoStressRun(m: ModelState): SimulationRun {
  const sc = SCENARIOS.find((s) => s.id === "sc-b")!;
  const choices = defaultChoices(sc);
  return { id: "run-demo-filing", scenarioId: sc.id, date: new Date(Date.now() - 21 * 86400000).toISOString(), modelVersion: m.version, choices, result: simulate(m, sc, choices) };
}

/** A valid empty operating model: structure without the Halvard demo content. */
export function createBlankModel(): ModelState {
  const m = createSeed();
  m.bodies = structuredClone(STARTER_BODIES);
  m.roles = structuredClone(STARTER_ROLES);
  m.processes = [];
  m.raci = {};
  m.decisionRights = [];
  m.workflows = [];
  m.controls = [];
  m.kpis = [];
  m.cdes = [];
  m.answers = {};
  m.dqIssues = [];
  m.dqRules = [];
  m.aiDatasets = [];
  m.aiRules = [];
  m.aiTools = [];
  m.terms = [];
  m.systems = [];
  m.flows = [];
  m.masterEntities = [];
  m.codeLists = [];
  m.processingActivities = [];
  m.retentionRules = [];
  m.policyExceptions = [];
  m.nis2Incidents = [];
  m.reports = [];
  m.documents = [];
  m.auditLog = [];
  m.periods = [];
  m.artefacts = {};
  m.activityStatus = {};
  m.delivery = {};
  m.areaMetricValues = {};
  m.commsPlan = [];
  m.adoption = {};
  m.ethicsReviews = [];
  m.runs = [];
  m.diagnosticNotes = {};
  m.diagnosticConfidence = {};
  m.diagnosticMode = "quick";
  m.kind = "own";
  delete m.orgName;
  delete m.officeName;
  m.version = 1;
  return m;
}
