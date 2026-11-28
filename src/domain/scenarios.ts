import type { Scenario } from "./types";

export const SCENARIOS: Scenario[] = [
  {
    id: "sc-a", code: "A", title: "Ownership conflict on a shared CDE",
    description: "Finance and Sales both claim ownership of \"Net Revenue\"; their definitions diverge on how returns are netted.",
    trigger: "A cross-check shows Net Revenue differs by 3.2% between Finance and Sales extracts.",
    regulatory: "Year-end audit; annual financial statements", difficulty: "Medium",
    processId: "p-cde-cert", deadlineHours: 120, cdeId: "cde-rev",
    decisionPoints: [
      { id: "a1", afterStep: 0, prompt: "Definitions diverge. How do you resolve the dispute?", options: [
        { id: "council", label: "Escalate to Council now", hoursDelta: 24, riskDelta: 0, clarityDelta: 10, note: "Council rules on a single definition." },
        { id: "negotiate", label: "Let domain owners negotiate", hoursDelta: 72, riskDelta: 1, clarityDelta: -10, note: "Owners negotiate bilaterally; slow and inconclusive." },
        { id: "interim", label: "Apply interim definition and log policy exception", hoursDelta: 8, riskDelta: 1, clarityDelta: -5, note: "Interim definition used; exception logged." },
      ] },
      { id: "a2", afterStep: 2, prompt: "The auditors need the certified figure. Publish or hold?", options: [
        { id: "hold", label: "Hold certification until the definition is final", hoursDelta: 24, riskDelta: 0, clarityDelta: 5, note: "Certification completed on the final definition." },
        { id: "caveat", label: "Certify with documented caveat", hoursDelta: 0, riskDelta: 1, clarityDelta: -5, note: "Certified with caveat; residual risk accepted." },
      ] },
    ],
  },
  {
    id: "sc-b", code: "B", title: "Critical DQ break 3 days before a statutory filing",
    description: "Unit prices are null on 4% of order lines, understating revenue. The statutory accounts are due in 72 hours.",
    trigger: "DQ monitoring flags a completeness breach on \"Unit Price\" (4.1% nulls).",
    regulatory: "Statutory filing deadline; external audit", difficulty: "Hard",
    processId: "p-dq", deadlineHours: 72, cdeId: "cde-price",
    decisionPoints: [
      { id: "b1", afterStep: 0, prompt: "Triage rates the issue critical. What remediation path?", options: [
        { id: "tactical", label: "Tactical backfill from the pricing system", hoursDelta: -24, riskDelta: 0, clarityDelta: 0, note: "Manual backfill shortens remediation." },
        { id: "strategic", label: "Wait for strategic pipeline fix", hoursDelta: 24, riskDelta: 1, clarityDelta: 0, note: "Root fix takes longer." },
        { id: "conservative", label: "Publish with a conservative estimate", hoursDelta: -48, riskDelta: 1, clarityDelta: -5, note: "Figure estimated but filing on time." },
      ] },
      { id: "b2", afterStep: 2, prompt: "Fix validated partially. Inform the auditors?", options: [
        { id: "notify", label: "Proactively inform the auditors", hoursDelta: 4, riskDelta: -1, clarityDelta: 10, note: "Transparent disclosure reduces audit risk." },
        { id: "silent", label: "File without disclosure", hoursDelta: 0, riskDelta: 1, clarityDelta: -10, note: "Undisclosed data limitation." },
      ] },
    ],
  },
  {
    id: "sc-c", code: "C", title: "Unowned CDE discovered during the annual data attestation",
    description: "\"Inventory on Hand\" has no owner while the COO must sign the annual data quality attestation.",
    trigger: "Attestation pack review finds Inventory on Hand without an accountable owner.",
    regulatory: "Annual data quality attestation; internal audit", difficulty: "Hard",
    processId: "p-lineage", deadlineHours: 120, cdeId: "cde-stock",
    decisionPoints: [
      { id: "c1", afterStep: 0, prompt: "No owner for Inventory on Hand. Who takes it?", options: [
        { id: "interim-owner", label: "Appoint Head of Data Governance as interim owner", hoursDelta: 12, riskDelta: 0, clarityDelta: 5, note: "Interim owner appointed pending Council ratification." },
        { id: "council", label: "Escalate to Council for permanent owner", hoursDelta: 48, riskDelta: 0, clarityDelta: 15, note: "Permanent owner appointed, slower." },
        { id: "proceed", label: "Proceed without owner and footnote attestation", hoursDelta: 0, riskDelta: 2, clarityDelta: -20, note: "Attestation qualified." },
      ] },
      { id: "c2", afterStep: 2, prompt: "The COO asks for assurance before signing.", options: [
        { id: "audit", label: "Request internal audit spot-check", hoursDelta: 24, riskDelta: -1, clarityDelta: 5, note: "Independent assurance obtained." },
        { id: "sign", label: "Sign based on owner attestation", hoursDelta: 0, riskDelta: 0, clarityDelta: 0, note: "Signed on first-line evidence." },
      ] },
    ],
  },
  {
    id: "sc-d", code: "D", title: "Steward departure causes SLA breaches",
    description: "The Supply Chain Data Steward resigns with immediate effect; the lineage and inventory issue queue builds up.",
    trigger: "Supply Chain Data Steward leaves; 14 open items in queue.",
    regulatory: "Internal SLAs; supplier reporting commitments", difficulty: "Medium",
    processId: "p-lineage", deadlineHours: 120, vacateRoleIds: ["r-sc-steward"],
    decisionPoints: [
      { id: "d1", afterStep: 0, prompt: "Queue is building. How do you cover?", options: [
        { id: "reassign", label: "Reassign to Sales Data Steward temporarily", hoursDelta: 12, riskDelta: 0, clarityDelta: 0, note: "Coverage restored, other domain slows." },
        { id: "contractor", label: "Hire contractor (1 week onboarding)", hoursDelta: 72, riskDelta: 1, clarityDelta: 0, note: "Delay while onboarding." },
        { id: "defer", label: "Defer low-priority items", hoursDelta: 0, riskDelta: 1, clarityDelta: -5, note: "Backlog persists." },
      ] },
      { id: "d2", afterStep: 2, prompt: "Attestation is late. Request extension?", options: [
        { id: "extend", label: "Request internal deadline extension", hoursDelta: 0, riskDelta: 1, clarityDelta: 0, note: "Extension granted but noted." },
        { id: "push", label: "Push through with overtime", hoursDelta: -12, riskDelta: 0, clarityDelta: -5, note: "Delivered with overtime." },
      ] },
    ],
  },
  {
    id: "sc-e", code: "E", title: "New source system onboarded without lineage",
    description: "A new e-commerce platform feeds the gross margin calculation but was onboarded without lineage mapping.",
    trigger: "Finance analytics detects an unexplained margin movement from the new e-commerce feed.",
    regulatory: "Management reporting; external audit", difficulty: "Severe",
    processId: "p-onboard", deadlineHours: 240, cdeId: "cde-margin", requireLineage: 80,
    decisionPoints: [
      { id: "e1", afterStep: 1, prompt: "Lineage gaps confirmed. Keep the feed live?", options: [
        { id: "freeze", label: "Freeze feed until lineage complete", hoursDelta: 48, riskDelta: -1, clarityDelta: 5, note: "Feed frozen; manual fallback used." },
        { id: "parallel", label: "Run parallel cross-checks", hoursDelta: 24, riskDelta: 0, clarityDelta: 0, note: "Matching controls added." },
        { id: "live", label: "Keep live and document risk", hoursDelta: 0, riskDelta: 2, clarityDelta: -10, note: "Unmitigated lineage risk." },
      ] },
      { id: "e2", afterStep: 3, prompt: "Strengthen onboarding policy?", options: [
        { id: "gate", label: "Add lineage gate to onboarding checklist", hoursDelta: 8, riskDelta: -1, clarityDelta: 10, note: "Preventive control added." },
        { id: "none", label: "No change", hoursDelta: 0, riskDelta: 0, clarityDelta: 0, note: "Policy unchanged." },
      ] },
    ],
  },
];
