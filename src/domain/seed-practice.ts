import { PRACTICE_ACTIVITIES, type ActivityStatus, type CommsItem, type EthicsReview } from "./practice";

export const EXTRA_ARTEFACTS: Record<string, "Missing" | "Draft" | "Approved"> = {
  "eth-principles": "Draft",
  "eth-risk": "Missing",
  "eth-reviews": "Draft",
  "bd-strategy": "Draft",
  "bd-sources": "Missing",
  "bd-experiments": "Missing",
  "chg-vision": "Draft",
  "chg-comms": "Draft",
  "chg-adoption": "Missing",
};

/** Starter activity statuses: foundations exist, newer disciplines are thin. */
export const ACTIVITY_STATUS: Record<string, ActivityStatus> = Object.fromEntries(
  PRACTICE_ACTIVITIES.map((a) => {
    const done = new Set(["governance-a1", "governance-a6", "governance-a7", "governance-a10", "governance-a13", "governance-a14", "architecture-a1", "modeling-a1", "storage-a1", "security-a2", "integration-a4", "mdm-a2", "metadata-a4", "dq-a1", "dq-a2", "dq-a3", "dq-a4", "dq-a5", "dq-a6", "ai-a1"]);
    const wip = new Set(["governance-a5", "governance-a12", "governance-a17", "architecture-a2", "architecture-a3", "modeling-a2", "storage-a3", "security-a3", "integration-a1", "content-a1", "mdm-a1", "bi-a1", "metadata-a1", "metadata-a2", "ai-a2", "ethics-a1", "ethics-a2", "change-a3", "change-a4"]);
    const st: ActivityStatus = done.has(a.id) ? "done" : wip.has(a.id) ? "in_progress" : "not_started";
    return [a.id, st];
  }),
);

export const AREA_METRIC_VALUES: Record<string, number> = {
  "governance-m2": 3,
  "governance-m3": 70,
  "architecture-m1": 60,
  "modeling-m1": 40,
  "modeling-m2": 35,
  "storage-m2": 2,
  "security-m2": 55,
  "content-m1": 20,
  "content-m2": 40,
  "mdm-m1": 8,
  "mdm-m2": 50,
  "bi-m1": 45,
  "bi-m2": 6,
  "ethics-m2": 0,
  "bigdata-m1": 30,
  "bigdata-m2": 1,
};

export const COMMS_PLAN: CommsItem[] = [
  { id: "cm1", audience: "Executive committee and council", message: "Why a single operating model is needed, and the decisions we are asking them to take.", channel: "Council meeting + one-page brief", channelKind: "Briefing", ownerRoleId: "r-cdo", cadence: "Monthly", status: "Active" },
  { id: "cm2", audience: "Domain data owners", message: "What 'accountable for a data element' means in practice, and the first decisions we need from them.", channel: "Workshop + written role profile", channelKind: "Workshop", ownerRoleId: "r-hodg", cadence: "Fortnightly", status: "Active" },
  { id: "cm3", audience: "Data stewards", message: "How to raise issues, update terms and apply quality rules in the agreed tools.", channel: "Hands-on clinic", channelKind: "Workshop", ownerRoleId: "r-dq-lead", cadence: "Weekly", status: "Planned" },
  { id: "cm4", audience: "All staff who handle customer or supplier data", message: "Classification, sharing rules and how to ask for access or report a quality problem.", channel: "Intranet article + short briefing", channelKind: "Intranet", ownerRoleId: "r-hodg", cadence: "Quarterly", status: "Planned" },
  { id: "cm5", audience: "Warehouse, sales and finance analysts", message: "Which reports are certified, and how to request a new certified dataset.", channel: "Community of practice", channelKind: "Team meeting", ownerRoleId: "r-compliance-lead", cadence: "Monthly", status: "Done" },
];

export const ADOPTION_SEED: Record<string, number> = { awareness: 3, desire: 2, knowledge: 2, ability: 2, reinforcement: 1 };

export const ETHICS_REVIEWS: EthicsReview[] = [
  { id: "er-1", title: "Customer tiering used in service levels", purpose: "Assign Gold / Silver / Bronze tiers from trailing revenue to set service levels.", risks: "Smaller or newer customers could be systematically de-prioritised without a path to review.", mitigations: "Publish the rules, allow a human override, and review edge cases quarterly.", ownerRoleId: "r-sales-owner", harmTypes: [], status: "Approved", updated: "2026-06-12" },
  { id: "er-2", title: "Supplier risk scoring from combined internal and external data", purpose: "Flag suppliers that may fail delivery or quality obligations.", risks: "External scores may encode geography or size bias; suppliers have no way to contest a flag.", mitigations: "Document every source, keep a contest path, and exclude attributes that are not operationally justified.", ownerRoleId: "r-hodg", harmTypes: [], status: "In review", updated: "2026-11-02" },
];
