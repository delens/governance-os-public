/**
 * Practice catalogue: practices, methods, measures, organisation models and
 * maturity-level criteria used across the missions. Wording is our own.
 */

import { areasForMission } from "./missions";

export type ActivityStatus = "not_started" | "in_progress" | "done";
export const ACTIVITY_STATUSES: { id: ActivityStatus; label: string }[] = [
  { id: "not_started", label: "Not started" },
  { id: "in_progress", label: "In progress" },
  { id: "done", label: "Done" },
];

export interface PracticeActivity {
  id: string;
  areaId: string;
  name: string;
  purpose: string;
  /** Typical accountable role in the Halvard model. */
  ownerRoleId: string;
}

export interface PracticeTechnique {
  id: string;
  areaId: string;
  name: string;
  purpose: string;
}

export interface PracticeMetricDef {
  id: string;
  areaId: string;
  name: string;
  unit: string;
  direction: "higher" | "lower";
  target: number;
  /** When set, current is computed from the live model. */
  kind: "live" | "manual";
}

export type OrgModelKind = "centralized" | "replicated" | "federated" | "hybrid";

export interface OrgModelOption {
  id: OrgModelKind;
  name: string;
  summary: string;
  bestWhen: string;
  watchOut: string;
  implications: string[];
}

export interface MaturityLevelDef {
  level: number;
  name: string;
  short: string;
  criteria: string;
}

export const MATURITY_LEVELS: MaturityLevelDef[] = [
  { level: 1, name: "Ad hoc", short: "Ad hoc", criteria: "People improvise. Success depends on whoever happens to be in the room, and the same situation is handled differently next time." },
  { level: 2, name: "Emerging", short: "Emerging", criteria: "Some roles and habits are appearing, but they are uneven and easy to bypass." },
  { level: 3, name: "Working", short: "Working", criteria: "An agreed way of working is in use for the situations that matter, even if some of it is still manual." },
  { level: 4, name: "Embedded", short: "Embedded", criteria: "The practice is the default. It is measured, owned and hard to skip." },
  { level: 5, name: "Leading", short: "Leading", criteria: "The organisation spots patterns, improves the practice, and prevents the same failure from recurring." },
];

/** Below the scoring scale and described, not selected. */
export const MATURITY_FLOOR = {
  level: 0,
  name: "Not yet in place",
  criteria: "There is no organised practice yet. This sits below the scale used in the diagnostic.",
};

export const maturityLevel = (score: number): MaturityLevelDef =>
  MATURITY_LEVELS.reduce((acc, l) => (score >= l.level - 0.5 ? l : acc), MATURITY_LEVELS[0]!);

export const ORG_MODELS: OrgModelOption[] = [
  {
    id: "centralized", name: "Centralised",
    summary: "One data governance office oversees every subject area and sets a single set of policies, standards and priorities.",
    bestWhen: "The organisation is of moderate size, or critical data must be controlled the same way everywhere.",
    watchOut: "The centre can become a bottleneck; local knowledge may be under-used.",
    implications: [
      "The Data Governance Council and CDO office decide policy and exceptions for all domains.",
      "Standards, the glossary and the issue process are shared; local variation needs a formal exception.",
      "Stewards still sit in the business, but they follow one operating rhythm.",
    ],
  },
  {
    id: "replicated", name: "Replicated",
    summary: "Each business unit runs its own governance team, but all units adopt the same operating model, roles and standards.",
    bestWhen: "Units are large and distinct, yet the group still wants a consistent way of working.",
    watchOut: "Without a light centre, the copies drift and common data (customers, products) fragments.",
    implications: [
      "Each unit has a local owner and steward structure that mirrors the group pattern.",
      "Group standards and a shared glossary still apply to data used across units.",
      "Implementation can be staged unit by unit, on the same template.",
    ],
  },
  {
    id: "federated", name: "Federated",
    summary: "A central body coordinates with the business units to keep definitions and standards consistent, while units remain accountable for their own data.",
    bestWhen: "A diverse group needs both local accountability and a common language for shared data.",
    watchOut: "Decision rights must be explicit or the centre and the units will pull in different directions.",
    implications: [
      "The centre owns the policy framework, shared glossary and cross-domain disputes.",
      "Units appoint owners and stewards and may add local procedures that do not conflict with group standards.",
      "Implementation can follow different calendars, provided shared data stays aligned.",
    ],
  },
  {
    id: "hybrid", name: "Hybrid",
    summary: "Critical shared data (customers, products, finance, suppliers) is governed centrally; unit-specific data is governed locally under group principles.",
    bestWhen: "Some data truly is enterprise-wide and the rest is not — the usual case in a manufacturing group.",
    watchOut: "The boundary between 'shared' and 'local' must be written down or it will be argued over case by case.",
    implications: [
      "A published list of shared critical data elements sits under the CDO office.",
      "Local data follows group principles (ownership, classification, quality) but local tolerances and procedures.",
      "Cross-domain changes to shared data go through the central decision path.",
    ],
  },
];

export type CommsStatus = "Planned" | "Active" | "Done";
export const COMMS_STATUSES: CommsStatus[] = ["Planned", "Active", "Done"];

/** Adoption checkpoints used to see whether a change is actually taking hold. */
export const ADOPTION_CHECKPOINTS = [
  { id: "awareness", name: "Awareness", prompt: "Do people understand why the change is needed?" },
  { id: "desire", name: "Desire", prompt: "Are they willing to take part and support it?" },
  { id: "knowledge", name: "Knowledge", prompt: "Do they know what to do differently?" },
  { id: "ability", name: "Ability", prompt: "Can they apply the new skills and behaviours in their work?" },
  { id: "reinforcement", name: "Reinforcement", prompt: "Is the change recognised, measured and rewarded so it lasts?" },
] as const;
export type AdoptionId = typeof ADOPTION_CHECKPOINTS[number]["id"];

export const COMMS_CHANNELS = ["Briefing", "Email", "Town hall", "Intranet", "Workshop", "Team meeting", "Other"] as const;
export type CommsChannel = (typeof COMMS_CHANNELS)[number];
export const COMMS_CADENCES = ["Once", "Weekly", "Bi-weekly", "Fortnightly", "Monthly", "Quarterly", "As needed"] as const;

export interface CommsItem {
  id: string;
  audience: string;
  message: string;
  channel: string;
  /** Structured channel; `channel` may hold a short detail. */
  channelKind?: CommsChannel;
  ownerRoleId: string;
  cadence: string;
  status: CommsStatus;
}

export type EthicsStatus = "Draft" | "In review" | "Approved" | "Rejected";
export const ETHICS_STATUSES: EthicsStatus[] = ["Draft", "In review", "Approved", "Rejected"];

export type EthicsHarm = "unfair-outcome" | "privacy" | "safety" | "misinformation" | "confidentiality" | "other";
export const ETHICS_HARMS: { id: EthicsHarm; label: string }[] = [
  { id: "unfair-outcome", label: "Unfair or biased outcome" },
  { id: "privacy", label: "Privacy / personal data" },
  { id: "safety", label: "Safety" },
  { id: "misinformation", label: "Misleading or unchecked output" },
  { id: "confidentiality", label: "Confidentiality or intellectual property" },
  { id: "other", label: "Other" },
];

export interface EthicsReview {
  id: string;
  title: string;
  purpose: string;
  risks: string;
  harmTypes?: EthicsHarm[];
  mitigations: string;
  ownerRoleId: string;
  status: EthicsStatus;
  updated: string;
}

const A = (areaId: string, n: number, name: string, purpose: string, ownerRoleId: string): PracticeActivity =>
  ({ id: `${areaId}-a${n}`, areaId, name, purpose, ownerRoleId });
const T = (areaId: string, n: number, name: string, purpose: string): PracticeTechnique =>
  ({ id: `${areaId}-t${n}`, areaId, name, purpose });
const M = (areaId: string, n: number, name: string, unit: string, direction: PracticeMetricDef["direction"], target: number, kind: PracticeMetricDef["kind"]): PracticeMetricDef =>
  ({ id: `${areaId}-m${n}`, areaId, name, unit, direction, target, kind });

export const PRACTICE_ACTIVITIES: PracticeActivity[] = [
  A("governance", 1, "Define data governance for the organisation", "Agree what 'governing data' means here: scope, authority and expected outcomes.", "r-cdo"),
  A("governance", 2, "Perform a readiness assessment", "Judge culture, sponsorship, skills and current practices before launching the programme.", "r-hodg"),
  A("governance", 3, "Discover and align with the business", "Map how data supports strategy, products and obligations, and where the pain is.", "r-hodg"),
  A("governance", 4, "Develop organisational touchpoints", "Connect governance to risk, finance, legal, HR, architecture and operations.", "r-hodg"),
  A("governance", 5, "Develop the data governance strategy", "Set priorities, funding, sequencing and success measures for the programme.", "r-cdo"),
  A("governance", 6, "Define the operating framework", "Choose the organisation model, bodies, decision rights and ways of working.", "r-hodg"),
  A("governance", 7, "Develop goals, principles and policies", "Write and approve the principles and the policies that follow from them.", "r-cdo"),
  A("governance", 8, "Underwrite data management projects", "Sponsor and gate projects that create or change critical data.", "r-cdo"),
  A("governance", 9, "Engage change management", "Treat the programme as an organisational change, not only a set of documents.", "r-hodg"),
  A("governance", 10, "Run issue management", "Log, escalate and close disputes about ownership, definitions, quality and access.", "r-hodg"),
  A("governance", 11, "Assess regulatory and policy obligations", "List the external and internal rules that data must satisfy and who owns each one.", "r-compliance-lead"),
  A("governance", 12, "Implement the operating model", "Stand up bodies, roles, procedures and the first wave of work.", "r-hodg"),
  A("governance", 13, "Sponsor standards and procedures", "Approve detailed standards (definition, quality, access, retention) and keep them current.", "r-hodg"),
  A("governance", 14, "Develop the business glossary", "Make sure terms have owners, definitions and a path to approval.", "r-hodg"),
  A("governance", 15, "Coordinate with architecture groups", "Keep the operating model and the data landscape pointing the same way.", "r-architect"),
  A("governance", 16, "Sponsor data asset valuation", "Describe the value and cost of critical data so priorities can be set with evidence.", "r-cdo"),
  A("governance", 17, "Embed governance in the organisation", "Build the practices into day-to-day jobs, incentives and management reporting.", "r-cdo"),

  A("architecture", 1, "Establish the data architecture practice", "Set principles, the enterprise model, the target landscape and the review gate.", "r-architect"),
  A("architecture", 2, "Integrate with enterprise architecture", "Make sure new solutions are reviewed against the target landscape and system-of-record rules.", "r-architect"),
  A("architecture", 3, "Maintain the data flow map", "Keep critical flows current so impact analysis is possible.", "r-architect"),

  A("modeling", 1, "Plan for data modeling", "Agree which domains need models, the standards to use and who reviews them.", "r-architect"),
  A("modeling", 2, "Build the data models", "Produce conceptual, logical and physical models for critical domains.", "r-architect"),
  A("modeling", 3, "Review the data models", "Have stewards confirm that models match approved terms and business rules.", "r-fin-steward"),
  A("modeling", 4, "Maintain the data models", "Version models when the business or the systems change.", "r-architect"),

  A("storage", 1, "Manage database and platform technology", "Choose, configure and support the platforms that hold critical data.", "r-custodian"),
  A("storage", 2, "Operate stored data through its lifecycle", "Backup, recover, monitor, retain and dispose of data to agreed objectives.", "r-custodian"),
  A("storage", 3, "Test recovery of critical systems", "Evidence a restore at least annually for systems that hold confidential or restricted data.", "r-custodian"),

  A("security", 1, "Identify data security and privacy requirements", "List legal, contractual and internal requirements that apply to Halvard data.", "r-compliance-lead"),
  A("security", 2, "Define the data security policy", "Set classification, access, sharing and incident principles.", "r-cdo"),
  A("security", 3, "Define and apply security standards", "Turn the policy into classification rules, recertification and handling standards.", "r-custodian"),
  A("security", 4, "Recertify access to sensitive data", "Have owners confirm, at least twice a year, who may still access confidential and restricted data.", "r-sales-owner"),

  A("integration", 1, "Plan and analyse integration needs", "Identify the flows, contracts and controls required for critical data movement.", "r-architect"),
  A("integration", 2, "Design integration solutions", "Choose patterns (batch, API, stream) and design reconciliations.", "r-architect"),
  A("integration", 3, "Develop integration solutions", "Build and test the flows and their controls.", "r-custodian"),
  A("integration", 4, "Implement and monitor", "Run the flows, watch completeness and accuracy, and retire manual hops.", "r-dq-lead"),

  A("content", 1, "Plan document and records lifecycle", "Agree the file plan, retention and the repositories that count as official.", "r-hodg"),
  A("content", 2, "Manage the records lifecycle", "Capture, retain, apply legal holds and dispose of records on schedule.", "r-records"),
  A("content", 3, "Publish and deliver content", "Make official documents findable, versioned and available to those who need them.", "r-records"),

  A("mdm", 1, "Run master data operations", "Match, merge and distribute golden records for customers, suppliers, products and entities.", "r-cust-owner"),
  A("mdm", 2, "Manage reference data", "Give every shared code list an owner and a change path.", "r-hodg"),
  A("mdm", 3, "Publish master data to consuming systems", "Make sure local copies are fed from the hub, not maintained by hand.", "r-architect"),

  A("bi", 1, "Understand reporting and analytics requirements", "Capture who needs which decisions, with which definitions and freshness.", "r-fin-owner"),
  A("bi", 2, "Define and maintain the warehouse architecture", "Keep layers, grain and the path from source to certified dataset clear.", "r-architect"),
  A("bi", 3, "Develop and populate certified datasets", "Build and load the datasets approved for decision-making.", "r-custodian"),
  A("bi", 4, "Implement and maintain the report portfolio", "Keep an inventory of reports with owners, and retire duplicates.", "r-compliance-lead"),

  A("metadata", 1, "Define the metadata strategy", "Decide what metadata must exist, who cares for it and how it is used.", "r-hodg"),
  A("metadata", 2, "Understand metadata requirements", "Collect business, technical and operational metadata needs from each area.", "r-architect"),
  A("metadata", 3, "Define the metadata architecture", "Design how the glossary, catalogue and lineage hang together.", "r-architect"),
  A("metadata", 4, "Create and maintain metadata", "Keep terms, technical records and lineage current, with owners and review dates.", "r-fin-steward"),
  A("metadata", 5, "Query, report and analyse metadata", "Use metadata to find data, assess impact and report coverage.", "r-hodg"),

  A("dq", 1, "Define what 'good data' means here", "Agree dimensions, thresholds and how quality will be judged.", "r-dq-lead"),
  A("dq", 2, "Define a data quality strategy", "Set priorities, funding and the operating model for quality work.", "r-hodg"),
  A("dq", 3, "Identify critical data and business rules", "Tie rules and tolerances to each critical data element, with owner sign-off.", "r-fin-owner"),
  A("dq", 4, "Perform an initial quality assessment", "Profile and score current data so the backlog is based on evidence.", "r-dq-lead"),
  A("dq", 5, "Prioritise improvements and set goals", "Choose the issues and rules that will move business outcomes first.", "r-dq-lead"),
  A("dq", 6, "Deploy quality operations", "Monitor, log issues, find root cause and close them within the SLA.", "r-dq-lead"),

  A("ai", 1, "Inventory AI systems and their datasets", "Know every system, its purpose, owner, risk class and data sources.", "r-ai-lead"),
  A("ai", 2, "Document training and run-time datasets", "Record origin, preparation, assumptions and gaps before production use.", "r-ai-lead"),
  A("ai", 3, "Examine datasets for bias and mitigate", "Test, record results and obtain owner sign-off on mitigations.", "r-sales-owner"),

  A("ethics", 1, "Review current data handling practices", "See how data is collected, combined, used and shared today, including dark or informal uses.", "r-hodg"),
  A("ethics", 2, "Identify principles, practices and risk factors", "Write the principles Halvard will hold itself to, and the ways it could fail them.", "r-cdo"),
  A("ethics", 3, "Create an ethical handling strategy and roadmap", "Prioritise the uses that need review, training and tighter controls first.", "r-cdo"),
  A("ethics", 4, "Adopt an ethical risk model", "Use a consistent way to judge harm to people, partners and the business before a use is approved.", "r-compliance-lead"),
  A("ethics", 5, "Review significant data uses", "Run a documented review for uses that profile people, automate decisions or combine data in new ways.", "r-hodg"),

  A("bigdata", 1, "Define the data science strategy and business need", "Be clear which decisions or products the work is for, and how success will be judged.", "r-scientist"),
  A("bigdata", 2, "Choose data sources", "Select sources with known origin, quality, rights and sensitivity.", "r-scientist"),
  A("bigdata", 3, "Acquire and ingest sources", "Bring data in under the same classification, consent and retention rules as the rest of the estate.", "r-custodian"),
  A("bigdata", 4, "Develop hypotheses and methods", "State the question, the method and the assumptions before modelling starts.", "r-scientist"),
  A("bigdata", 5, "Integrate and align data for analysis", "Reconcile identities, grains and time periods so results can be trusted.", "r-architect"),
  A("bigdata", 6, "Explore data with models", "Iterate transparently, keeping a record of experiments and rejected paths.", "r-scientist"),
  A("bigdata", 7, "Deploy and monitor", "Put approved models into use with monitoring for drift, bias and data change.", "r-ai-lead"),

  A("change", 1, "Establish urgency and the case for change", "Show why current data practices are costing the business, in language leaders recognise.", "r-cdo"),
  A("change", 2, "Form a guiding coalition", "Bring together leaders who can sponsor, unblock and model the new behaviour.", "r-cdo"),
  A("change", 3, "Develop and communicate the vision", "Describe the future operating model simply, and repeat it in many forums.", "r-hodg"),
  A("change", 4, "Prepare and run the communication plan", "Target audiences, messages, channels, owners and cadence — and collect feedback.", "r-hodg"),
  A("change", 5, "Create short-term wins and remove obstacles", "Deliver visible improvements and fix the rules, tools or incentives that get in the way.", "r-hodg"),
  A("change", 6, "Measure adoption and anchor the change", "Track awareness, desire, knowledge, ability and reinforcement, and build them into management routines.", "r-hodg"),
];

export const PRACTICE_TECHNIQUES: PracticeTechnique[] = [
  T("governance", 1, "Readiness and stakeholder interviews", "Surface culture, sponsorship and conflicting incentives before designing the model."),
  T("governance", 2, "Decision-rights matrix", "Write down who decides, who is consulted and how exceptions escalate."),
  T("governance", 3, "Governance scorecard", "Report value, effectiveness and sustainability of the programme to the council."),
  T("architecture", 1, "Target-state roadmapping", "Show the sequence from the current landscape to the intended one."),
  T("architecture", 2, "Architecture review gate", "Stop build on critical data until the design has been reviewed."),
  T("modeling", 1, "Conceptual-to-physical modeling chain", "Keep business meaning attached as models become more technical."),
  T("modeling", 2, "Model review walkthroughs", "Have stewards confirm entities, relationships and names against the glossary."),
  T("storage", 1, "Recovery testing", "Prove that backups actually restore, to an agreed objective."),
  T("storage", 2, "Capacity and growth studies", "Plan storage and retention from measured volume, not guesswork."),
  T("security", 1, "Classification workshops", "Have owners classify their data against a simple, shared scheme."),
  T("security", 2, "Access recertification campaigns", "Time-boxed owner reviews of who still needs access."),
  T("integration", 1, "Canonical interface contracts", "Agree payload, frequency, quality and owner before a flow goes live."),
  T("integration", 2, "Reconciliation controls", "Prove counts and totals across hops, especially after manual steps."),
  T("content", 1, "File plan design", "Group records by series, owner and retention, not by folder habit."),
  T("content", 2, "Legal hold procedure", "Freeze disposal the moment a hold is declared."),
  T("mdm", 1, "Match and survivorship rules", "Decide how duplicates are found and which source wins on each attribute."),
  T("mdm", 2, "Code-list change control", "Treat reference data changes as releases, with an owner and a date."),
  T("bi", 1, "Certified dataset pattern", "Only board and statutory reports use datasets that have been signed off."),
  T("bi", 2, "Report inventory and rationalisation", "One owner, one definition, retire the rest."),
  T("metadata", 1, "Term lifecycle", "Draft, review, approve, re-confirm, deprecate — with an owner at every step."),
  T("metadata", 2, "Lineage attestation", "Owners periodically confirm that documented flows still match reality."),
  T("dq", 1, "Rule library with tolerances", "Each critical element has rules, a threshold and an owner-agreed tolerance."),
  T("dq", 2, "Root-cause before close", "An issue is not closed until the cause and the fix are recorded."),
  T("ai", 1, "Dataset documentation (datasheets)", "Origin, preparation, assumptions and known gaps, written before use."),
  T("ai", 2, "Bias examination with sign-off", "Compare group outcomes, mitigate, and have the owner accept residual risk."),
  T("ethics", 1, "Ethical risk review", "A structured look at who could be harmed, how, and what will be done about it."),
  T("ethics", 2, "Principle-based challenge", "Ask whether a use is lawful, fair, transparent and respectful of people, not only whether it is allowed."),
  T("bigdata", 1, "Source rights and quality screening", "Do not ingest what you may not use, or cannot explain."),
  T("bigdata", 2, "Experiment log", "Keep enough history of hypotheses and results that a finding can be reproduced or retired."),
  T("change", 1, "Guiding coalition", "A small group of leaders who sponsor, unblock and model the change."),
  T("change", 2, "Multi-channel communication plan", "The same simple message, repeated in the forums people already use, with a way to talk back."),
  T("change", 3, "Adoption measurement", "Check awareness, desire, knowledge, ability and reinforcement, not only that a document was issued."),
];

export const PRACTICE_METRICS: PracticeMetricDef[] = [
  M("governance", 1, "% of critical data elements with a named owner", "%", "higher", 100, "live"),
  M("governance", 2, "Open policy exceptions past their expiry", "count", "lower", 0, "manual"),
  M("governance", 3, "Council decisions taken within the agreed time", "%", "higher", 90, "manual"),
  M("architecture", 1, "% of new solutions passing architecture review", "%", "higher", 95, "manual"),
  M("architecture", 2, "% of critical flows documented", "%", "higher", 100, "live"),
  M("modeling", 1, "% of critical domains with a reviewed logical model", "%", "higher", 80, "manual"),
  M("modeling", 2, "% of physical attributes mapped to a glossary term", "%", "higher", 80, "manual"),
  M("storage", 1, "% of critical systems with a tested restore in 12 months", "%", "higher", 100, "live"),
  M("storage", 2, "Systems past retention with data not yet disposed", "count", "lower", 0, "manual"),
  M("security", 1, "% of systems with a classification assigned", "%", "higher", 100, "live"),
  M("security", 2, "Access reviews completed on time", "%", "higher", 100, "manual"),
  M("integration", 1, "% of documented flows with a reconciliation control", "%", "higher", 100, "live"),
  M("integration", 2, "Manual flows still carrying critical data", "count", "lower", 0, "live"),
  M("content", 1, "% of record series with retention assigned", "%", "higher", 100, "manual"),
  M("content", 2, "Legal holds applied within 24 hours", "%", "higher", 100, "manual"),
  M("mdm", 1, "Duplicate rate of customer master records", "%", "lower", 2, "manual"),
  M("mdm", 2, "% of reference code lists under change control", "%", "higher", 100, "manual"),
  M("bi", 1, "% of key reports sourced from certified datasets", "%", "higher", 100, "manual"),
  M("bi", 2, "Published reports without a named owner", "count", "lower", 0, "manual"),
  M("metadata", 1, "Approved glossary terms", "terms", "higher", 20, "live"),
  M("metadata", 2, "% of critical data elements linked to an approved term", "%", "higher", 90, "live"),
  M("dq", 1, "% of critical data elements covered by a quality rule", "%", "higher", 100, "live"),
  M("dq", 2, "Open critical quality issues", "issues", "lower", 0, "live"),
  M("ai", 1, "% of AI datasets documented", "%", "higher", 100, "live"),
  M("ai", 2, "AI datasets failing the bias screen", "count", "lower", 0, "live"),
  M("ethics", 1, "Significant data uses with a completed ethics review", "count", "higher", 8, "live"),
  M("ethics", 2, "Ethics reviews older than 12 months still marked approved", "count", "lower", 0, "manual"),
  M("bigdata", 1, "Production models with an owner and documented sources", "%", "higher", 100, "manual"),
  M("bigdata", 2, "Sources ingested without a recorded right to use", "count", "lower", 0, "manual"),
  M("change", 1, "Communication activities delivered against the plan", "%", "higher", 90, "live"),
  M("change", 2, "Average adoption checkpoint score (1–5)", "score", "higher", 4, "live"),
];

export const activitiesFor = (areaId: string) => PRACTICE_ACTIVITIES.filter((a) => a.areaId === areaId);
export const techniquesFor = (areaId: string) => PRACTICE_TECHNIQUES.filter((t) => t.areaId === areaId);
export const metricsFor = (areaId: string) => PRACTICE_METRICS.filter((m) => m.areaId === areaId);

export const practicesForMission = (missionId: string) => {
  const ids = new Set(areasForMission(missionId).map((a) => a.id));
  return PRACTICE_ACTIVITIES.filter((a) => ids.has(a.areaId));
};
export const methodsForMission = (missionId: string) => {
  const ids = new Set(areasForMission(missionId).map((a) => a.id));
  return PRACTICE_TECHNIQUES.filter((t) => ids.has(t.areaId));
};
export const measuresForMission = (missionId: string) => {
  const ids = new Set(areasForMission(missionId).map((a) => a.id));
  return PRACTICE_METRICS.filter((m) => ids.has(m.areaId));
};
