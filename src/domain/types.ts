import type { ActivityStatus, CommsItem, EthicsReview, OrgModelKind } from "./practice";

/**
 * Governance OS domain model.
 * The model is storage-agnostic: it is plain serialisable data with no references to
 * browser storage, so it can later be persisted in a cloud or self-hosted backend unchanged.
 */

export type BodyType = "council" | "cdo_office" | "domain_owner" | "steward" | "custodian" | "dq_team" | "other";
export type Domain = "Finance" | "Sales" | "Supply Chain" | "Customer" | "Operations" | "IT" | "HR";
export const DOMAINS: Domain[] = ["Finance", "Sales", "Supply Chain", "Customer", "Operations", "IT", "HR"];

export interface GovernanceBody {
  id: string;
  name: string;
  type: BodyType;
  description: string;
  parentId?: string;
  members: number;
  cadence?: string;
}

export interface Role {
  id: string;
  name: string;
  bodyId: string;
  /** Person name, or null if no one is named yet. */
  holder: string | null;
  domain?: Domain;
  /** % availability, 0-100 */
  capacity: number;
  backupRoleId?: string;
  /**
   * Editable starter/template role. A missing person is not a deliberate vacancy —
   * the next step is to assign a person, not to treat the post as empty.
   */
  template?: boolean;
}

export interface Process {
  id: string;
  name: string;
  description: string;
  regulatory: boolean;
}

export type RaciValue = "R" | "A" | "C" | "I" | null;
export type RaciMatrix = Record<string, Record<string, RaciValue>>;

export interface DecisionRight {
  id: string;
  decision: string;
  ownerRoleId: string;
  escalationRoleId: string;
  threshold: string;
}

export interface WorkflowStep {
  id: string;
  name: string;
  roleId: string;
  slaHours: number;
  escalationRoleId?: string;
  escalateAfterHours?: number;
}

export interface Workflow {
  id: string;
  processId: string;
  name: string;
  steps: WorkflowStep[];
}

export interface Control {
  id: string;
  name: string;
  type: "preventive" | "detective" | "corrective";
  frequency: string;
  ownerRoleId: string;
  linkedProcessId: string;
  /** Mission this control reports to. When unset it follows the linked process. */
  missionId?: string;
  /** Day the control was last performed with evidence or tested (YYYY-MM-DD). */
  lastTested?: string;
  /** What that test found. */
  testResult?: ControlResult;
}

export const CONTROL_RESULTS = ["effective", "partly effective", "not effective"] as const;
export type ControlResult = (typeof CONTROL_RESULTS)[number];

export const CONTROL_FREQUENCIES = [
  "Continuous", "Daily", "Weekly", "Monthly", "Quarterly", "Semi-annual", "Annually",
  "Per event", "Per change", "Per dataset", "Per issue", "Per model release", "Per onboarding", "Per release",
] as const;
export type ControlFrequency = (typeof CONTROL_FREQUENCIES)[number];

export const MEETING_CADENCES = ["Weekly", "Bi-weekly", "Monthly", "Quarterly", "Ad hoc"] as const;
export type MeetingCadence = (typeof MEETING_CADENCES)[number];

export type KpiMetric = "ai_rules_covered" | "cde_owned" | "cde_certified" | "lineage" | "open_critical_dq" | "steward_util" | "cde_rule_coverage" | "terms_approved" | "cde_term_linked" | "flows_controlled" | "artefacts_approved" | "dq_sla_closure" | "dq_avg_resolution";

export interface Kpi {
  id: string;
  name: string;
  formula: string;
  target: number;
  current: number;
  unit: string;
  direction: "higher" | "lower";
  /** When set, current is computed live from the model. */
  metric?: KpiMetric;
  /** Mission this measure reports to. When unset it follows the live metric, if any. */
  missionId?: string;
  /** Role that answers for the measure: keeps it current and explains a miss. */
  ownerRoleId?: string | null;
  history: number[];
}

export interface DataElement {
  id: string;
  name: string;
  domain: Domain;
  ownerRoleId: string | null;
  stewardRoleId: string | null;
  regulatoryReports: string[];
  lineageCoverage: number;
  /** "flows" when the coverage is worked out from documented flows; otherwise a typed estimate. */
  lineageSource?: "flows" | "estimate";
  certified: boolean;
}

export interface AssessmentQuestion {
  id: string;
  missionId: string;
  title: string;
  /** Concrete situation the respondent recognises from their work. */
  situation: string;
  /** Five behavioural descriptions, from weakest to strongest practice. */
  levels: [string, string, string, string, string];
  impact?: number;
  effort?: "S" | "M" | "L";
  inQuick?: boolean;
}

/** Standard data quality dimensions. */
export type DQDimension = "Completeness" | "Uniqueness" | "Validity" | "Accuracy" | "Consistency" | "Integrity" | "Timeliness" | "Reasonableness";
export const DQ_DIMENSIONS: DQDimension[] = ["Completeness", "Uniqueness", "Validity", "Accuracy", "Consistency", "Integrity", "Timeliness", "Reasonableness"];

/**
 * Threshold bands for a pass rate, in percent. At or above `acceptable` is green (and "on target" at or above
 * `target`), from `minimum` up to `acceptable` is amber, below `minimum` is red. Defaults are 99 / 97.5 / 95.
 */
export interface DQBands {
  target: number;
  acceptable: number;
  minimum: number;
}

/**
 * Link from a business rule to a CDE. `tolerance` is the minimum pass % agreed with the owner for that CDE;
 * `target` and `acceptable` override the rule's bands for this CDE when set.
 */
export interface DQRuleLink {
  cdeId: string;
  tolerance: number;
  target?: number;
  acceptable?: number;
}

/**
 * Business rules state what good data means in business language and have a business owner.
 * Technical rules implement a business rule at field and system level; their results roll up into it.
 */
export type DQRuleKind = "business" | "technical";

/** What a data quality failure costs the business, for the cost-of-poor-quality estimate. */
export const COST_DRIVERS = ["scrap", "returns", "late deliveries", "rework", "write-offs", "manual effort", "penalties"] as const;
export type CostDriver = (typeof COST_DRIVERS)[number];

export interface DQRule {
  id: string;
  name: string;
  dimension: DQDimension;
  /** What the rule checks, in business language. */
  check: string;
  /** Minimum pass percentage (red below it). */
  threshold: number;
  /** Pass % the owner aims for. Defaults to 99. */
  target: number;
  /** Pass % the owner can live with (green at or above it). Defaults to 97.5. */
  acceptable: number;
  /** Latest measured pass percentage. For a business rule with technical rules, the rolled-up result is used instead. */
  passRate: number;
  /** CDE links. Technical rules inherit the links of the business rule they implement and keep this empty. */
  links: DQRuleLink[];
  /** Suggested remediation used to prefill DQ issues. */
  remediation: string;
  kind: DQRuleKind;
  /** Business rule: the accountable business owner (role id). */
  ownerRoleId?: string | null;
  /** Technical rule: the business rule it implements. */
  implementsRuleId?: string;
  /** Technical rule: the executable check, e.g. "sales_order.currency_code IN ref_currency.iso_code". */
  expression?: string;
  /** Technical rule: system where the check runs (system id). */
  systemId?: string;
  /** Technical rule: table and field checked, e.g. "sales_order.currency_code". */
  field?: string;
  /** Technical rule: the technical owner (role id). */
  technicalOwnerRoleId?: string | null;
  /** Business rule: estimated monthly cost (model currency) while the rule is below its minimum. */
  costPerMonth?: number;
  costDriver?: CostDriver;
}

/** Training/validation/test dataset of an AI system, with group outcome rates for a bias screen. */
export interface AiDataset {
  id: string;
  name: string;
  system: string;
  ownerRoleId: string;
  protectedAttribute: string;
  /** Positive-outcome rate of the reference (privileged) group, 0-1. */
  privilegedRate: number;
  /** Positive-outcome rate of the comparison (unprivileged) group, 0-1. */
  unprivilegedRate: number;
  rows: number;
  /** Data governance documentation in place (origin, preparation, assumptions, gaps). */
  documented: boolean;
}

/** How sensitive a source of data is, for deciding what AI tools may use it. */
export type DataSensitivity = "Public" | "Internal" | "Confidential" | "Personal data";
export const SENSITIVITIES: DataSensitivity[] = ["Public", "Internal", "Confidential", "Personal data"];

/** Why people might feed this source into an AI tool. */
export type AiPurpose = "drafting" | "staff-qa" | "forecasting" | "quality-check" | "support" | "automation" | "other";
export const AI_PURPOSES: { id: AiPurpose; label: string }[] = [
  { id: "drafting", label: "Drafting or summarising" },
  { id: "staff-qa", label: "Answering staff questions" },
  { id: "forecasting", label: "Forecasting or planning" },
  { id: "quality-check", label: "Quality or defect checks" },
  { id: "support", label: "Customer or supplier support" },
  { id: "automation", label: "Process automation" },
  { id: "other", label: "Other" },
];

/**
 * EU AI Act risk bands, in plain language.
 * "Limited" is the transparency band (people should know they are dealing with AI).
 */
export type AiActRisk = "minimal" | "limited" | "high-risk" | "prohibited";
export const AI_ACT_RISKS: { id: AiActRisk; label: string; hint: string }[] = [
  { id: "minimal", label: "Minimal", hint: "Everyday tools with little risk to people's rights or safety." },
  { id: "limited", label: "Limited / transparency", hint: "People should be told they are interacting with AI, or that content is AI-generated." },
  { id: "high-risk", label: "High-risk", hint: "Uses that can seriously affect health, safety or fundamental rights, such as some uses in employment, education or critical infrastructure." },
  { id: "prohibited", label: "Prohibited", hint: "Uses the EU bans, such as social scoring or certain biometric practices." },
];

/** How this organisation relates to the AI system under the EU AI Act. */
export type AiActRole = "provider" | "deployer" | "both" | "not-applicable";
export const AI_ACT_ROLES: { id: AiActRole; label: string; hint: string }[] = [
  { id: "deployer", label: "Deployer", hint: "You use an AI system under your authority, including a tool you bought or subscribed to." },
  { id: "provider", label: "Provider", hint: "You place an AI system or general-purpose model on the market, or put it into service under your name." },
  { id: "both", label: "Both", hint: "You build or brand a system and also use it yourself." },
  { id: "not-applicable", label: "Not applicable / not sure", hint: "Record this for now and review it with counsel if the use is important." },
];

/** A named AI tool people may use, from a list you manage. */
export interface AiTool {
  id: string;
  name: string;
  /** Data processing agreement with the vendor. Missing means nobody has checked. */
  dpa?: ToolDpa;
  /** Whether the vendor may use what people type to train its models. */
  training?: ToolTraining;
  /** How long the vendor keeps prompts and outputs, in plain words (for example "30 days", "not stored"). */
  retention?: string;
}

export type ToolDpa = "signed" | "in-progress" | "none" | "unknown";
export const TOOL_DPA: { id: ToolDpa; label: string }[] = [
  { id: "signed", label: "Signed" }, { id: "in-progress", label: "Being negotiated" }, { id: "none", label: "None" }, { id: "unknown", label: "Not checked" },
];
export type ToolTraining = "no" | "yes" | "unknown";
export const TOOL_TRAINING: { id: ToolTraining; label: string }[] = [
  { id: "no", label: "No, excluded by contract" }, { id: "yes", label: "Yes" }, { id: "unknown", label: "Not checked" },
];

/** What AI tools may do with a source. A missing value means no decision has been taken yet. */
export type AiPermission = "Allowed" | "Allowed if anonymised" | "Internal AI tools only" | "Not allowed";
export const AI_PERMISSIONS: AiPermission[] = ["Allowed", "Allowed if anonymised", "Internal AI tools only", "Not allowed"];

/** One decision about how AI tools may use one source of company data (a mailbox, a system, a document set). */
export interface AiRule {
  id: string;
  /** Plain name of the source, for example "Shared mailboxes". */
  source: string;
  /** Optional link to a system in the catalogue. */
  systemId?: string | null;
  /** Critical data elements from the catalogue that this rule covers. */
  cdeIds?: string[];
  ownerRoleId: string | null;
  sensitivity: DataSensitivity;
  permission: AiPermission | null;
  /** Legacy free-text tool list; kept in sync with toolIds after upgrade. */
  tools: string;
  /** Approved AI tools, chosen from the model's managed list (aiTools). */
  toolIds?: string[];
  purpose?: AiPurpose | null;
  /** EU AI Act risk band for this use, or null if not yet assessed. */
  aiActRisk?: AiActRisk | null;
  /** Provider, deployer, both, or not applicable. */
  actRole?: AiActRole | null;
  conditions: string;
  /** Optional free-text notes (length-limited). */
  notes?: string;
  /** Prompts and outputs are logged. */
  logged: boolean;
  /** ISO date (yyyy-mm-dd) of the last review, or null if never reviewed. */
  reviewed: string | null;
  /** EU AI Act deployer duties already in place, for high-risk uses. */
  duties?: DeployerDuty[];
  /** Art. 27(1) applies: we are a body governed by public law or a private entity providing public services, or the use is credit scoring or life and health insurance pricing (Annex III 5(b), 5(c)). */
  friaApplies?: boolean;
}

export type DeployerDuty = "instructions" | "oversight" | "input" | "monitor" | "logs" | "workers" | "informed" | "fria";
/** Deployer duties for high-risk AI systems, Regulation (EU) 2024/1689 Article 26 and Article 27. Article 27 only applies in the cases in AiRule.friaApplies. */
export const DEPLOYER_DUTIES: { id: DeployerDuty; label: string; ref: string }[] = [
  { id: "instructions", label: "Used as the provider's instructions for use say", ref: "Art. 26(1)" },
  { id: "oversight", label: "Human oversight given to named people with the competence, training and authority", ref: "Art. 26(2)" },
  { id: "input", label: "Input data we control is relevant and sufficiently representative", ref: "Art. 26(4)" },
  { id: "monitor", label: "Operation monitored; provider told about risks and serious incidents", ref: "Art. 26(5)" },
  { id: "logs", label: "Logs under our control kept for at least six months", ref: "Art. 26(6)" },
  { id: "workers", label: "Workers and their representatives told before use at work", ref: "Art. 26(7)" },
  { id: "informed", label: "People subject to its decisions are told it is used", ref: "Art. 26(11)" },
  { id: "fria", label: "Fundamental rights impact assessment done before first use", ref: "Art. 27" },
];

export type Severity = "critical" | "high" | "medium" | "low";

export type DQStage = "Logged" | "Triage" | "Assigned" | "Remediation" | "Validation" | "Closed";
export const DQ_STAGES: DQStage[] = ["Logged", "Triage", "Assigned", "Remediation", "Validation", "Closed"];

export type IssueRootCause = "source" | "process" | "definition" | "interface" | "unknown" | "other";
export const ISSUE_ROOT_CAUSES: { id: IssueRootCause; label: string }[] = [
  { id: "source", label: "Source system error" },
  { id: "process", label: "Process or handover" },
  { id: "definition", label: "Unclear or conflicting definition" },
  { id: "interface", label: "Interface or mapping" },
  { id: "unknown", label: "Not yet known" },
  { id: "other", label: "Other" },
];

export interface DQIssue {
  id: string;
  title: string;
  cdeId: string;
  report: string;
  severity: Severity;
  stage: DQStage;
  ownerRoleId: string | null;
  opened: string;
  slaDue: string;
  rootCause: string;
  /** Structured root-cause class; `rootCause` keeps the short note. */
  rootCauseKind?: IssueRootCause;
  remediation: string;
  /** DQ rules that detected or govern the issue. */
  ruleIds?: string[];
  history: { at: string; stage: DQStage; note: string }[];
  /** Estimated monthly cost (model currency) while the issue is open. */
  costPerMonth?: number;
  costDriver?: CostDriver;
}

export type FixRoute = "/ai-rules" | "/design" | "/configure" | "/assess" | "/simulate" | "/dq-issues" | "/catalog" | "/missions" | "/change" | "/protect" | "/registers";

export type AutoFix =
  | { kind: "setSingleA"; processId: string; roleId: string }
  | { kind: "assignBackup"; roleId: string; backupRoleId: string }
  | { kind: "addEscalation"; workflowId: string; stepId: string; roleId: string }
  | { kind: "assignCdeOwner"; cdeId: string; roleId: string }
  | { kind: "assignCdeSteward"; cdeId: string; roleId: string }
  | { kind: "setTolerance"; ruleId: string; cdeId: string; tolerance: number }
  | { kind: "fixAiRule"; ruleId: string; gapId: string };

export interface Weakness {
  id: string;
  category: string;
  severity: Severity;
  title: string;
  evidence: string;
  /** Governance impact: what goes wrong for the organisation if the weakness is left open. */
  impact: string;
  fix: string;
  link: { to: FixRoute; tab?: string };
  autoFix?: AutoFix;
}

export interface DecisionOption {
  id: string;
  label: string;
  hoursDelta: number;
  riskDelta: number;
  clarityDelta: number;
  note: string;
}

export interface DecisionPoint {
  id: string;
  afterStep: number;
  prompt: string;
  options: DecisionOption[];
}

export interface Scenario {
  id: string;
  code: string;
  title: string;
  description: string;
  trigger: string;
  regulatory: string;
  difficulty: "Medium" | "Hard" | "Severe";
  processId: string;
  deadlineHours: number;
  cdeId?: string;
  vacateRoleIds?: string[];
  requireLineage?: number;
  decisionPoints: DecisionPoint[];
}

export type SimEventKind = "info" | "delay" | "bottleneck" | "escalation" | "decision" | "resolved" | "failure";

export interface SimEvent {
  t: number;
  actor: string;
  action: string;
  kind: SimEventKind;
  decisionId?: string;
}

export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export interface SimulationResult {
  events: SimEvent[];
  pendingDecision?: DecisionPoint;
  totalHours: number;
  deadlineHours: number;
  regulatoryRisk: RiskLevel;
  clarity: number;
  bottlenecks: string[];
  score: number;
  outcome: "Resolved" | "Unresolved";
  weaknesses: Weakness[];
}

export interface SimulationRun {
  id: string;
  scenarioId: string;
  date: string;
  modelVersion: number;
  choices: Record<string, string>;
  result: SimulationResult;
}

/** Business glossary term lifecycle. */
export type TermStatus = "Draft" | "In review" | "Approved" | "Deprecated";
export const TERM_STATUSES: TermStatus[] = ["Draft", "In review", "Approved", "Deprecated"];
export type Classification = "Public" | "Internal" | "Confidential" | "Restricted";
export const CLASSIFICATIONS: Classification[] = ["Public", "Internal", "Confidential", "Restricted"];

export interface GlossaryTerm {
  id: string;
  name: string;
  definition: string;
  domain: Domain;
  status: TermStatus;
  ownerRoleId: string | null;
  stewardRoleId: string | null;
  /** CDEs that implement the term. */
  cdeIds: string[];
  synonyms: string[];
  classification: Classification;
  /** ISO date of the last change. */
  updated: string;
  /** ISO date when the definition must be re-confirmed by its owner. */
  reviewDue: string;
  history: { at: string; status: TermStatus; note: string }[];
}

/** Layers used to draw lineage from left (where data is created) to right (where it is used). */
export type SystemLayer = "Source" | "Integration" | "Storage" | "Consumption";
export const SYSTEM_LAYERS: SystemLayer[] = ["Source", "Integration", "Storage", "Consumption"];

/** Broad class of system; the product name stays in `tech`. */
export type SystemKind = "erp" | "crm" | "wms" | "mdm" | "data-warehouse" | "file-store" | "integration" | "bi" | "saas" | "custom" | "other";
export const SYSTEM_KINDS: { id: SystemKind; label: string }[] = [
  { id: "erp", label: "ERP" },
  { id: "crm", label: "CRM" },
  { id: "wms", label: "Warehouse / inventory" },
  { id: "mdm", label: "Master data" },
  { id: "data-warehouse", label: "Data warehouse or lake" },
  { id: "file-store", label: "File store" },
  { id: "integration", label: "Integration / pipeline" },
  { id: "bi", label: "Reporting / BI" },
  { id: "saas", label: "SaaS workspace" },
  { id: "custom", label: "Custom application" },
  { id: "other", label: "Other" },
];

/** Whether this system may fall under NIS2, as assessed by the organisation. */
export type Nis2Status = "not-assessed" | "out-of-scope" | "may-be-in-scope";
export const NIS2_STATUSES: { id: Nis2Status; label: string }[] = [
  { id: "not-assessed", label: "Not assessed" },
  { id: "out-of-scope", label: "Out of scope" },
  { id: "may-be-in-scope", label: "May be in scope" },
];

/** The answer to one NIS2 Article 21 question about a system. "unknown" is the default and never counts as a yes. */
export type Nis2Answer = "yes" | "no" | "unknown";
export const NIS2_ANSWERS: { id: Nis2Answer; label: string }[] = [
  { id: "unknown", label: "Not known" },
  { id: "yes", label: "Yes" },
  { id: "no", label: "No" },
];

/**
 * The Article 21 measures asked about each system that may be in NIS2 scope, in plain words. Backup and restore is the
 * sixth measure; it is answered by the restore test already on the system, so it has no field of its own here.
 * A "critical" measure turns the NIS2 light amber when it is no or not known; the others are listed as things to complete.
 */
export type Nis2MeasureField = "nis2Access" | "nis2Vulnerabilities" | "nis2Encryption" | "nis2IncidentHandling" | "nis2SupplierSecurity";
export const NIS2_MEASURES: { field: Nis2MeasureField; label: string; ask: string; critical: boolean }[] = [
  { field: "nis2Access", label: "Access control and MFA", ask: "Does everyone who logs in have their own account, with a second factor for admins and remote access?", critical: true },
  { field: "nis2Vulnerabilities", label: "Vulnerability handling", ask: "Are known weaknesses and security patches found and fixed on a schedule?", critical: true },
  { field: "nis2Encryption", label: "Encryption", ask: "Is the data encrypted where it is stored and where it travels?", critical: true },
  { field: "nis2IncidentHandling", label: "Incident handling", ask: "Is there a named person and a written way to report and respond to a security incident for this system?", critical: true },
  { field: "nis2SupplierSecurity", label: "Supplier security", ask: "Have you asked the system's suppliers how they secure it, and is it written in the contract?", critical: false },
];

/**
 * A security incident log entry for NIS2. Dates are "YYYY-MM-DDTHH:mm" (or a plain date) in local time, empty when not yet done.
 * For a significant incident the deadlines run from the moment of detection: early warning 24 hours, notification 72 hours, final report one month.
 */
export interface Nis2Incident {
  id: string;
  title: string;
  detectedOn: string;
  /** Systems affected. */
  systemIds: string[];
  /** Judged significant: serious disruption of the service or real harm to others. Only significant incidents must be reported. */
  significant: boolean;
  earlyWarningOn: string;
  notifiedOn: string;
  finalReportOn: string;
}

/** A supplier of a system (the software vendor, the hosting or maintenance provider) and when its security was last reviewed. */
export interface SystemSupplier {
  name: string;
  /** ISO date of the last check on how the supplier secures the system. Older than 12 months counts as not reviewed. */
  securityReviewedOn?: string;
}

export interface DataSystem {
  id: string;
  name: string;
  layer: SystemLayer;
  tech: string;
  custodianRoleId: string | null;
  /** A backup restore test has been done (storage & operations). With lastRestoreTest set, it must also be within 12 months. */
  recoveryTested: boolean;
  /** ISO date of the last restore test. Optional: when it is set and older than 12 months, recovery counts as not tested for NIS2. */
  lastRestoreTest?: string;
  /** Highest classification of data held. */
  classification: Classification;
  kind?: SystemKind;
  /** The system holds personal data (GDPR may apply). */
  personalData?: boolean;
  nis2Status?: Nis2Status;
  /** NIS2 Article 21 measures, asked only while nis2Status is "may-be-in-scope". Missing means "unknown". */
  nis2Access?: Nis2Answer;
  nis2Vulnerabilities?: Nis2Answer;
  nis2Encryption?: Nis2Answer;
  nis2IncidentHandling?: Nis2Answer;
  nis2SupplierSecurity?: Nis2Answer;
  /** Suppliers of this system, each with the date its security was reviewed. */
  suppliers?: SystemSupplier[];
}

export interface DataFlow {
  id: string;
  from: string;
  to: string;
  /** CDEs carried by the flow. */
  cdeIds: string[];
  mode: "Automated" | "Manual";
  /** A reconciliation or validation control runs on the flow. */
  controlled: boolean;
  /** Data contract agreed between the sending and receiving side, if any. */
  contract?: DataContract;
}

/** What the producer of a flow promises its consumer. */
export interface DataContract {
  status: "none" | "draft" | "agreed";
  /** Accountable on the producing side. */
  producerRoleId: string | null;
  /** Accountable on the consuming side. */
  consumerRoleId: string | null;
  /** Where the schema is described, or a short description. */
  schema: string;
  /** Data is delivered within this many hours of the business event. */
  freshnessHours: number | null;
  /** DQ rules checked on delivery. */
  ruleIds: string[];
  version: string;
  /** How a breaking change is announced, e.g. "30 days notice to the consumer owner". */
  changeNotice: string;
}

export type ArtefactStatus = "Missing" | "Draft" | "Approved";

/** What a piece of delivery evidence points at: a record in the model, a web address, or a written note. */
export type EvidenceKind =
  | "dq-rule" | "kpi" | "control" | "cde" | "term" | "process" | "workflow" | "system"
  | "ai-rule" | "ai-dataset" | "body" | "role" | "decision-right" | "ethics-review"
  | "url" | "note";

export interface EvidenceLink {
  kind: EvidenceKind;
  /** Id of the model record, the web address, or the note text, depending on kind. */
  ref: string;
}

/** Progress on one mission item: which "done when" points are ticked and what evidence is linked per deliverable. */
export interface ItemDelivery {
  /** Indices of the ticked "done when" points. */
  criteria: number[];
  /** Evidence per deliverable, keyed by the deliverable's position. */
  evidence: Record<string, EvidenceLink>;
  /** Second pair of eyes on a Done/Approved item. Missing on items that were never submitted. */
  review?: ItemReview;
}

export type ReviewState = "awaiting" | "approved" | "sent_back";

/** A reviewer's decision on delivered evidence. Only role ids and a short note are stored. */
export interface ItemReview {
  state: ReviewState;
  /** Role that approved or sent the item back. */
  reviewerRoleId?: string;
  /** Short reason when sent back (or an optional remark on approval). */
  note?: string;
  /** ISO date (yyyy-mm-dd) of the last change. */
  at: string;
}

/** A master data entity: one golden version of a business object shared by many systems. */
export interface MasterEntity {
  id: string;
  name: string;
  domain: Domain;
  /** System whose version wins (system of record). */
  systemOfRecordId: string | null;
  /** Hub or tool where matching and merging happen, if any. */
  hubSystemId?: string | null;
  /** Systems that consume the golden record. */
  consumerSystemIds: string[];
  ownerRoleId: string | null;
  stewardRoleId: string | null;
  cdeIds: string[];
  /** How two records are recognised as the same, e.g. "VAT number, or name + postcode". */
  matchRule: string;
  /** Which value wins when sources disagree. */
  survivorship: string;
  /** Golden records and the latest measured share of duplicates (%). */
  records: number;
  duplicatePct: number;
  /** Highest duplicate share (%) the owner accepts. */
  duplicateTolerancePct: number;
  /** Key attributes of the golden record and, for each, which value survives a merge. */
  attributes?: MasterAttribute[];
  /** Share of golden records with every required attribute filled (%). */
  completePct?: number;
  /** Possible duplicate pairs waiting for a steward to decide (match or not). */
  stewardQueue?: number;
}

/** How the surviving value of one attribute is chosen when sources disagree. */
export type SurvivorshipRule = "source-priority" | "most-recent" | "most-complete" | "most-frequent" | "steward";
export const SURVIVORSHIP_RULES: { id: SurvivorshipRule; label: string }[] = [
  { id: "source-priority", label: "Named system wins" },
  { id: "most-recent", label: "Most recent value" },
  { id: "most-complete", label: "Most complete value" },
  { id: "most-frequent", label: "Most frequent value" },
  { id: "steward", label: "Steward decides" },
];

/** One key attribute of a master entity, such as VAT number or delivery address. */
export interface MasterAttribute {
  name: string;
  rule: SurvivorshipRule;
  /** The system whose value wins when the rule is "source-priority". */
  winnerSystemId: string | null;
  /** A golden record is complete only when every required attribute is filled. */
  required: boolean;
}

/** A reference data code list maintained in one place and used across systems. */
export interface CodeList {
  id: string;
  name: string;
  /** External standard it follows, or "Internal". */
  standard: string;
  ownerRoleId: string | null;
  /** System where the list is maintained. */
  systemId: string | null;
  values: number;
  cdeIds: string[];
  /** How a value is added or retired. */
  changeProcess: string;
  lastReviewed: string;
  reviewDue: string;
}

/** One line of the retention schedule: how long a class of records is kept and what happens after. */
export interface RetentionRule {
  id: string;
  recordClass: string;
  /** Legal or business reason for the period, e.g. "Accounting law: 10 years". */
  basis: string;
  /** Kept for this many months after the trigger. */
  months: number;
  /** Event that starts the clock, e.g. "end of financial year". */
  trigger: string;
  action: "delete" | "anonymise" | "archive" | "review";
  systemIds: string[];
  processingActivityIds: string[];
  ownerRoleId: string | null;
  legalHold: boolean;
  /** Date of the last evidenced disposal run (ISO), empty when never run. */
  lastDisposal: string;
}

/** One approved (or requested) deviation from a data policy, with an end date. */
export interface PolicyException {
  id: string;
  /** What is allowed that the policy would not allow, in one line. */
  title: string;
  /** The policy or standard it deviates from. */
  policy: string;
  requesterRoleId: string | null;
  reason: string;
  /** ISO date the exception was requested. */
  requestedOn: string;
  /** ISO date it ends; empty when not set. */
  expiresOn: string;
  residualRisk: "low" | "medium" | "high";
  approverRoleId: string | null;
  status: "requested" | "approved" | "rejected" | "closed";
  /** The governance process it went through; the demo uses "Policy exception". */
  processId: string | null;
}

/** A report or dashboard in the certified reports register. */
export interface ReportAsset {
  id: string;
  name: string;
  systemId: string | null;
  ownerRoleId: string | null;
  audience: "board" | "regulator" | "external" | "management" | "operational";
  cdeIds: string[];
  status: "certified" | "in-review" | "not-certified";
  /** ISO dates; empty when never certified. */
  certifiedOn: string;
  recertifyDue: string;
}

export type LawfulBasis = "consent" | "contract" | "legal-obligation" | "vital-interests" | "public-task" | "legitimate-interests" | "not-set";
export const LAWFUL_BASES: { id: LawfulBasis; label: string }[] = [
  { id: "contract", label: "Contract (Art. 6(1)(b))" },
  { id: "legal-obligation", label: "Legal obligation (Art. 6(1)(c))" },
  { id: "legitimate-interests", label: "Legitimate interests (Art. 6(1)(f))" },
  { id: "consent", label: "Consent (Art. 6(1)(a))" },
  { id: "vital-interests", label: "Vital interests (Art. 6(1)(d))" },
  { id: "public-task", label: "Public task (Art. 6(1)(e))" },
  { id: "not-set", label: "Not set" },
];

/** A record of a processing activity (GDPR Art. 30(1)), with the systems that carry it. */
export interface ProcessingActivity {
  id: string;
  name: string;
  purpose: string;
  lawfulBasis: LawfulBasis;
  dataSubjects: string;
  dataCategories: string;
  recipients: string;
  /** Transfers outside the EEA and their safeguard, or "None". */
  transfers: string;
  /** Envisaged time limit for erasure. */
  retention: string;
  /** General description of technical and organisational security measures. */
  security: string;
  systemIds: string[];
  ownerRoleId: string | null;
  dpia: "done" | "needed" | "not-needed" | "not-assessed";
  /** Art. 30(1)(a): name and contact details of the controller (and any joint controller or EU representative). */
  controllerContact?: string;
  /** Art. 30(1)(a): contact details of the data protection officer, where one is designated. */
  dpoContact?: string;
  /** Whether the company decides why and how (controller), decides with another (joint controller) or acts for a customer (processor, Art. 30(2)). */
  role?: ProcessingRole;
  /** Art. 9 special categories in this processing (for example health data in sick-leave notes); empty when none. */
  specialCategories?: string;
  /** The Art. 9(2) condition relied on for those special categories (one of ART9_CONDITIONS, or older free text). */
  art9Condition?: string;
  /** Art. 30(2)(a), processor only: name and contact details of each controller we process for. */
  controllersServed?: string;
  /** Art. 30(2)(b), processor only: the categories of processing carried out for each controller. */
  processingForControllers?: string;
  /** The legal ground for a transfer outside the EEA: adequacy decision (Art. 45), safeguards such as standard contractual clauses or binding corporate rules (Art. 46-47), or a derogation (Art. 49). */
  transferSafeguard?: TransferSafeguard;
}

export type Currency = "EUR" | "PLN" | "SEK" | "NOK" | "GBP" | "CHF";
export const CURRENCIES: { id: Currency; label: string }[] = [
  { id: "EUR", label: "Euro (EUR)" }, { id: "PLN", label: "Polish zloty (PLN)" }, { id: "SEK", label: "Swedish krona (SEK)" },
  { id: "NOK", label: "Norwegian krone (NOK)" }, { id: "GBP", label: "Pound sterling (GBP)" }, { id: "CHF", label: "Swiss franc (CHF)" },
];

export type ProcessingRole = "controller" | "joint-controller" | "processor";
export const PROCESSING_ROLES: { id: ProcessingRole; label: string }[] = [
  { id: "controller", label: "Controller" }, { id: "joint-controller", label: "Joint controller" }, { id: "processor", label: "Processor (for a customer)" },
];
/** Art. 9(2) conditions for special category data, (a) to (j). */
export const ART9_CONDITIONS: { id: string; label: string }[] = [
  { id: "a", label: "Art. 9(2)(a): explicit consent" },
  { id: "b", label: "Art. 9(2)(b): obligations under employment and social security law" },
  { id: "c", label: "Art. 9(2)(c): vital interests, when consent cannot be given" },
  { id: "d", label: "Art. 9(2)(d): members of a not-for-profit body (political, religious, trade union)" },
  { id: "e", label: "Art. 9(2)(e): made public by the person themselves" },
  { id: "f", label: "Art. 9(2)(f): legal claims or courts" },
  { id: "g", label: "Art. 9(2)(g): substantial public interest set in law" },
  { id: "h", label: "Art. 9(2)(h): preventive or occupational medicine, health or social care" },
  { id: "i", label: "Art. 9(2)(i): public health" },
  { id: "j", label: "Art. 9(2)(j): archiving, research or statistics" },
];
export const ART9_NOT_APPLICABLE = "Not applicable";
export type TransferSafeguard = "not-set" | "adequacy" | "scc" | "bcr" | "derogation";
export const TRANSFER_SAFEGUARDS: { id: TransferSafeguard; label: string }[] = [
  { id: "not-set", label: "Not set" }, { id: "adequacy", label: "Adequacy decision (Art. 45)" }, { id: "scc", label: "Standard contractual clauses (Art. 46)" },
  { id: "bcr", label: "Binding corporate rules (Art. 47)" }, { id: "derogation", label: "Derogation (Art. 49)" },
];

/** A governed document: policy, standard, procedure, guideline or a kept record. */
export interface DocumentRecord {
  id: string;
  title: string;
  kind: "policy" | "standard" | "procedure" | "guideline" | "record";
  version: string;
  ownerRoleId: string | null;
  /** Who signs it off. Should not be the owner (four eyes). */
  approverRoleId: string | null;
  status: "draft" | "in-review" | "approved" | "retired";
  /** ISO date of the last approval, "" if never. */
  approvedOn: string;
  /** ISO date of the next review, "" if not set. */
  reviewDue: string;
  /** Where the document lives: an address or a path. */
  location: string;
  summary: string;
}
export const DOCUMENT_KINDS: DocumentRecord["kind"][] = ["policy", "standard", "procedure", "guideline", "record"];
export const DOCUMENT_STATUSES: DocumentRecord["status"][] = ["draft", "in-review", "approved", "retired"];

/** One line in the change log. Written automatically on every edit. */
export interface AuditEntry {
  id: string;
  /** ISO timestamp. */
  at: string;
  /** Model version after the change. */
  version: number;
  kind: "change" | "approval" | "period-close";
  /** Which part of the model, e.g. "Business rules". */
  area: string;
  action: "added" | "changed" | "removed" | "approved" | "sent back" | "closed period";
  /** The thing that changed, by name. */
  label: string;
  /** Short detail, e.g. "stage: Analysis → Remediation". */
  detail?: string;
}

/** What the model looked like at a period close, kept so the next steering report can say what moved. */
export interface PeriodSnapshot {
  id: string;
  /** ISO timestamp of the close. */
  at: string;
  label: string;
  health: number;
  kpis: Record<string, number>;
  openIssueIds: string[];
  /** Findings by title (titles name the object, so they are stable enough to compare). */
  findings: string[];
  /** Monthly cost of failure at the close, in the model currency. */
  exposure?: number;
  /** Per critical data element: the lowest pass rate of its business rules at the close (only elements with a rule). */
  cdeQuality?: Record<string, number>;
}

export interface ModelState {
  schemaVersion: string;
  /** "own" for a model the person started blank; missing or "demo" for the Halvard Group demo. */
  kind?: "demo" | "own";
  /** Set on the finished example (Nordvik Components). It is loaded as the person's own copy (kind "own"), and this marks where it came from. */
  example?: "nordvik";
  /** Company name shown in documents and file names. Falls back to the demo name or "Your company". */
  orgName?: string;
  /** Name of the team that runs data governance, e.g. "Enterprise Data Office". */
  officeName?: string;
  version: number;
  bodies: GovernanceBody[];
  roles: Role[];
  processes: Process[];
  raci: RaciMatrix;
  decisionRights: DecisionRight[];
  workflows: Workflow[];
  controls: Control[];
  kpis: Kpi[];
  cdes: DataElement[];
  questions: AssessmentQuestion[];
  answers: Record<string, number>;
  /** Target score per mission id. */
  targets: Record<string, number>;
  /** Optional evidence or notes per diagnostic question. */
  diagnosticNotes: Record<string, string>;
  diagnosticConfidence: Record<string, "low" | "medium" | "high">;
  diagnosticMode: "quick" | "full";
  runs: SimulationRun[];
  dqIssues: DQIssue[];
  dqRules: DQRule[];
  aiDatasets: AiDataset[];
  /** AI data usage rules, one per source of data. */
  aiRules: AiRule[];
  /** Managed list of approved AI tools that rules can reference. */
  aiTools?: AiTool[];
  /** Master data entities (customer, supplier, material...) with system of record, owner and match / survivorship rules. */
  masterEntities?: MasterEntity[];
  /** Reference data code lists (currencies, units of measure, reason codes...). */
  codeLists?: CodeList[];
  /** GDPR Article 30 records of processing activities, linked to systems. */
  processingActivities?: ProcessingActivity[];
  /** Retention schedule: one row per class of records. */
  retentionRules?: RetentionRule[];
  /** Certified reports register. */
  reports?: ReportAsset[];
  /** Policy exceptions register. */
  policyExceptions?: PolicyException[];
  /** NIS2 incident register: what happened, which systems, and the dates of the reports to the authority. */
  nis2Incidents?: Nis2Incident[];
  /** Documents and records register (demo and new models). */
  documents?: DocumentRecord[];
  /** Change log, newest last, capped. */
  auditLog?: AuditEntry[];
  /** Period closes, oldest first. */
  periods?: PeriodSnapshot[];
  terms: GlossaryTerm[];
  systems: DataSystem[];
  flows: DataFlow[];
  /** Status of each catalogue output, keyed by artefact id. */
  artefacts: Record<string, ArtefactStatus>;
  /** How the governance office is organised. */
  orgModel: OrgModelKind;
  /** Status of each practice activity, keyed by activity id. */
  activityStatus: Record<string, ActivityStatus>;
  /** Manual current values for practice metrics, keyed by metric id. */
  areaMetricValues: Record<string, number>;
  commsPlan: CommsItem[];
  /** Adoption checkpoint scores (1-5) for the change programme. */
  adoption: Record<string, number>;
  ethicsReviews: EthicsReview[];
  /** The person declined the starter role pack for an own model. */
  starterRolesDeclined?: boolean;
  /** The person declined (or already added) the starter processes and critical data for their weakest area. */
  starterPackDone?: boolean;
  /** Currency for cost-of-failure estimates and the board pack. EUR when not set. */
  currency?: Currency;
  /** Delivery checks (ticked criteria and linked evidence) per checklist item or output id. */
  delivery?: Record<string, ItemDelivery>;
}
