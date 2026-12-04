/**
 * Delivery evidence for the Halvard demo: what exists behind each checklist item and output that the
 * demo shows as done, approved or under way. Notes and links are fictional; entity links point at demo records.
 */
import type { EvidenceLink, ItemDelivery } from "./types";
import { guideShape } from "./guide-shapes";
import { itemOwnerRoleId } from "./engine/delivery";

const n = (ref: string): EvidenceLink => ({ kind: "note", ref });
const u = (path: string): EvidenceLink => ({ kind: "url", ref: `https://intranet.halvard.example/data-office/${path}` });
const r = (kind: EvidenceLink["kind"], ref: string): EvidenceLink => ({ kind, ref });

/** Items that are fully delivered: every point ticked and every deliverable linked, in order. */
const DELIVERED: Record<string, EvidenceLink[]> = {
  // checklist items shown as Done
  "governance-a1": [u("definition-and-scope-v2.pdf"), n("Executive committee minutes record the CDO's approval of the scope; kept with the council papers.")],
  "governance-a6": [r("body", "b-council"), u("operating-framework-one-pager.pdf")],
  "governance-a7": [u("data-governance-policy-v1.pdf"), n("Approved by the Data Governance Council at its inaugural meeting; recorded in the council minutes.")],
  "governance-a10": [n("The data quality issue procedure is published on the data office page and used by stewards."), r("process", "p-dq")],
  "governance-a13": [u("data-standards-register.xlsx"), n("Each standard lists an owner and a review date; the register is reviewed every year.")],
  "governance-a14": [r("term", "t-revenue"), r("workflow", "wf-glossary")],
  "architecture-a1": [n("Target landscape and principles agreed with IT architecture; summarised in the architecture decision log."), r("workflow", "wf-onboard")],
  "modeling-a1": [u("modelling-plan.pdf"), r("role", "r-architect")],
  "storage-a1": [r("system", "s-dwh"), n("Platform owners and support arrangements are listed in the IT service catalogue.")],
  "security-a2": [u("information-security-policy.pdf"), n("Approved by the executive committee; the signed approval is held by the Information Security Lead.")],
  "integration-a4": [r("control", "c9"), n("Manual hops are listed with dates: planning spreadsheets to the analytics lake and CRM to statutory accounts.")],
  "mdm-a2": [u("reference-code-lists.xlsx"), r("process", "p-mdm")],
  "metadata-a4": [r("term", "t-customer"), r("control", "c4"), r("system", "s-mdm")],
  "dq-a1": [u("data-quality-standard-v1.pdf"), r("dq-rule", "record_id_populated"), n("Finance and Sales data owners agreed the thresholds by email; the thread is kept with the standard.")],
  "dq-a3": [r("dq-rule", "amount_populated"), n("Domain owners signed off the tolerances in the stewardship meeting.")],
  "dq-a2": [u("data-quality-strategy-2026.pdf"), n("The plan names the quality lead and two domain stewards at about a day a week each; the CDO approved it in May.")],
  "dq-a4": [u("initial-quality-assessment-2026-q2.pdf"), r("dq-rule", "record_id_populated"), n("Problems found in the spring assessment are listed with example records; the domain owners walked through them in June.")],
  "dq-a5": [u("quality-improvement-plan-2026.xlsx"), r("kpi", "k3"), n("Owners accepted their improvement items and dates at the July stewardship meeting.")],
  "dq-a6": [r("process", "p-dq"), r("control", "c6"), r("kpi", "k3")],
  "ai-a1": [r("ai-dataset", "ai-eligibility-train"), n("The AI Lead confirmed the owner and risk class of each system in the inventory review.")],
  // outputs shown as Approved
  "gov-charter": [u("governance-charter-v1.pdf"), n("Approved by the council; the decision is recorded in the council minutes.")],
  "gov-policy": [u("data-governance-policy-v1.pdf"), n("Approval recorded in the council minutes and filed with the policy.")],
  "arc-review": [u("architecture-review-checklist.pdf"), n("Used on the last three projects that touched critical data; outcomes are in the project files.")],
  "mod-standards": [u("modelling-and-naming-standards.pdf")],
  "ops-recovery": [u("backup-and-recovery-plan.pdf")],
  "ops-runbook": [u("data-platform-runbook.pdf")],
  "sec-class": [u("classification-scheme.pdf"), r("system", "s-erp")],
  "int-onboard": [r("control", "c8")],
  "mdm-sor": [r("system", "s-mdm")],
  "meta-glossary": [r("term", "t-revenue"), r("workflow", "wf-glossary")],
  "dq-rules": [r("dq-rule", "currency_domain"), n("Approved by the quality lead and the Finance and Sales data owners.")],
  "dq-scorecard": [r("kpi", "k9"), n("Reviewed in the monthly Data Governance Council minutes.")],
  "dq-process": [u("issue-management-procedure.pdf"), r("workflow", "wf-dq")],
};

/** Items under way: some points ticked, some evidence linked (null = not yet). */
const PARTIAL: Record<string, { criteria: number[]; evidence: (EvidenceLink | null)[] }> = {
  "governance-a5": { criteria: [0], evidence: [u("governance-plan-draft.docx"), null] },
  "governance-a12": { criteria: [0, 1], evidence: [n("Minutes exist for the first two council meetings and the first stewards' meeting."), null] },
  "governance-a17": { criteria: [], evidence: [null, null] },
  "architecture-a2": { criteria: [0], evidence: [n("Two architecture reviews completed so far; the others are still to be scheduled."), null] },
  "architecture-a3": { criteria: [0], evidence: [r("system", "s-etl"), null, null] },
  "modeling-a2": { criteria: [0], evidence: [n("Conceptual model drafted for Customer and Order; logical models are in progress."), null] },
  "storage-a3": { criteria: [0, 1], evidence: [r("system", "s-crm"), null] },
  "security-a3": { criteria: [0], evidence: [u("classification-scheme.pdf"), r("system", "s-erp"), null] },
  "integration-a1": { criteria: [0], evidence: [r("control", "c9"), null] },
  "content-a1": { criteria: [], evidence: [null, null] },
  "mdm-a1": { criteria: [0], evidence: [n("Match rules for customers drafted; supplier rules are not yet written."), r("control", "c14"), null] },
  "bi-a1": { criteria: [], evidence: [null, null] },
  "metadata-a1": { criteria: [0], evidence: [u("metadata-strategy-draft.docx"), null] },
  "metadata-a2": { criteria: [0], evidence: [n("Catalogue needs gathered from the Finance, Sales and Operations stewards; ranking them is still to do."), null] },
  "ai-a2": { criteria: [0], evidence: [r("ai-dataset", "ai-eligibility-test")] },
  "ethics-a1": { criteria: [0], evidence: [n("Two significant uses identified so far: customer tiering and supplier risk scoring."), r("ethics-review", "er-1")] },
  "ethics-a2": { criteria: [], evidence: [null, null] },
  "change-a3": { criteria: [0], evidence: [n("Short vision statement drafted and discussed with the executive sponsor."), null] },
  "change-a4": { criteria: [0], evidence: [n("Two town-hall slots and a steward newsletter delivered; more are planned."), null] },
  // outputs shown as Draft
  "gov-roles": { criteria: [0], evidence: [u("role-profiles-draft.docx"), null, null] },
  "gov-comms": { criteria: [0], evidence: [n("Draft plan written; the entries are still to be added to the adoption module."), null, null] },
  "arc-edm": { criteria: [0], evidence: [u("conceptual-data-model-draft.pdf"), null] },
  "arc-flows": { criteria: [0], evidence: [r("system", "s-etl"), null] },
  "mod-logical": { criteria: [], evidence: [u("logical-models-customer-order.pdf")] },
  "ops-retention": { criteria: [0], evidence: [u("retention-schedule-draft.xlsx"), null] },
  "sec-access": { criteria: [0], evidence: [r("control", "c13"), null] },
  "int-recon": { criteria: [0], evidence: [r("control", "c9")] },
  "meta-catalog": { criteria: [0], evidence: [r("system", "s-dwh"), null] },
  "meta-lineage": { criteria: [0], evidence: [r("cde", "cde-rev"), null] },
  "ai-inventory": { criteria: [0], evidence: [r("ai-dataset", "ai-eligibility-train")] },
  "ai-datasheets": { criteria: [0], evidence: [r("ai-dataset", "ai-eligibility-train")] },
  "eth-principles": { criteria: [], evidence: [n("Principles are drafted and with the Data Protection Officer for comment.")] },
  "chg-vision": { criteria: [0], evidence: [n("Vision and case drafted with the sponsor; not yet approved.")] },
  "chg-comms": { criteria: [], evidence: [n("Plan entered in the adoption module with audiences and owners; messages still to be written.")] },
};

/** Delivered demo items a reviewer has not looked at yet, so the review queue has something to show. */
export const DEMO_AWAITING_REVIEW = new Set(["dq-a6", "dq-scorecard"]);

/** Reviewer for a delivered demo item: the CDO, or the Head of Data Governance when the CDO owns the item. */
export const demoReviewer = (id: string) => (itemOwnerRoleId(id) === "r-cdo" ? "r-hodg" : "r-cdo");
const DEMO_REVIEW_DAY = "2026-11-20";

export const isDemoDelivered = (id: string) => id in DELIVERED;

export function seedDelivery(): Record<string, ItemDelivery> {
  const out: Record<string, ItemDelivery> = {};
  for (const [id, links] of Object.entries(DELIVERED)) {
    const g = guideShape(id);
    out[id] = {
      criteria: Array.from({ length: g?.done ?? 0 }, (_, i) => i),
      evidence: Object.fromEntries(links.map((l, i) => [String(i), { ...l }])),
      review: DEMO_AWAITING_REVIEW.has(id) ? { state: "awaiting", at: DEMO_REVIEW_DAY } : { state: "approved", reviewerRoleId: demoReviewer(id), at: DEMO_REVIEW_DAY },
    };
  }
  for (const [id, p] of Object.entries(PARTIAL)) {
    out[id] = { criteria: [...p.criteria], evidence: Object.fromEntries(p.evidence.flatMap((l, i) => (l ? [[String(i), { ...l }]] : []))) };
  }
  return out;
}
