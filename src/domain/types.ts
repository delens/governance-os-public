import type { ActivityStatus, CommsItem, EthicsReview, OrgModelKind } from "./practice";

/**
 * Governance OS domain model.
 * The model is storage-agnostic: it is plain serialisable data with no references to
 * browser storage, so it can later be persisted in a cloud or self-hosted backend unchanged.
 */

export type BodyType = "council" | "cdo_office" | "domain_owner" | "steward" | "custodian" | "dq_team" | "other";
export type Domain = "Finance" | "Sales" | "Supply Chain" | "Customer" | "Operations" | "IT";
export const DOMAINS: Domain[] = ["Finance", "Sales", "Supply Chain", "Customer", "Operations", "IT"];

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
  /** Person name, or null = VACANT */
  holder: string | null;
  domain?: Domain;
  /** % availability, 0-100 */
  capacity: number;
  backupRoleId?: string;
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
}

export type KpiMetric = "ai_rules_covered" | "cde_owned" | "cde_certified" | "lineage" | "open_critical_dq" | "steward_util" | "cde_rule_coverage" | "terms_approved" | "cde_term_linked" | "flows_controlled" | "artefacts_approved";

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

/** Link from a rule to a CDE with the tolerance (minimum pass %) agreed for that CDE. */
export interface DQRuleLink {
  cdeId: string;
  tolerance: number;
}

export interface DQRule {
  id: string;
  name: string;
  dimension: DQDimension;
  /** What the rule checks, in business language. */
  check: string;
  /** Library default: minimum pass percentage. */
  threshold: number;
  /** Latest measured pass percentage. */
  passRate: number;
  links: DQRuleLink[];
  /** Suggested remediation used to prefill DQ issues. */
  remediation: string;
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
  ownerRoleId: string | null;
  sensitivity: DataSensitivity;
  permission: AiPermission | null;
  /** AI tools people may use with this source, as a free-text list. */
  tools: string;
  conditions: string;
  /** Prompts and outputs are logged. */
  logged: boolean;
  /** ISO date (yyyy-mm-dd) of the last review, or null if never reviewed. */
  reviewed: string | null;
}

export type Severity = "critical" | "high" | "medium" | "low";

export type DQStage = "Logged" | "Triage" | "Assigned" | "Remediation" | "Validation" | "Closed";
export const DQ_STAGES: DQStage[] = ["Logged", "Triage", "Assigned", "Remediation", "Validation", "Closed"];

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
  remediation: string;
  /** DQ rules that detected or govern the issue. */
  ruleIds?: string[];
  history: { at: string; stage: DQStage; note: string }[];
}

export type FixRoute = "/ai-rules" | "/design" | "/configure" | "/assess" | "/simulate" | "/dq-issues" | "/catalog" | "/missions" | "/change" | "/protect";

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

export interface DataSystem {
  id: string;
  name: string;
  layer: SystemLayer;
  tech: string;
  custodianRoleId: string | null;
  /** Backup / recovery tested within the last 12 months (storage & operations). */
  recoveryTested: boolean;
  /** Highest classification of data held. */
  classification: Classification;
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
}

export type ArtefactStatus = "Missing" | "Draft" | "Approved";

export interface ModelState {
  schemaVersion: string;
  /** "own" for a model the person started blank; missing or "demo" for the Halvard Group demo. */
  kind?: "demo" | "own";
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
}
