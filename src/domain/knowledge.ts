/**
 * Internal practice catalogue used to roll missions up (artefacts, RACI, policies).
 * Not shown as a chapter list in the product UI.
 */

export interface AreaArtefact { id: string; name: string; purpose: string }
export interface AreaActivity { name: string; A: string; R: string[]; C: string[]; I: string[] }

export type AreaId = string;
export interface KnowledgeArea {
  id: string;
  /** Outcome mission this catalogue entry rolls into. */
  missionId: string;
  name: string;
  short: string;
  goal: string;
  /** Legacy diagnostic themes used only when upgrading older saved models. */
  domains: string[];
  capabilities: string[];
  roles: string[];
  artefacts: AreaArtefact[];
  measures: string[];
  policy: { title: string; statements: string[] };
  activities: AreaActivity[];
}

const A = (id: string, name: string, purpose: string): AreaArtefact => ({ id, name, purpose });
const ACT = (name: string, a: string, r: string[], c: string[] = [], i: string[] = []): AreaActivity => ({ name, A: a, R: r, C: c, I: i });

export const KNOWLEDGE_AREAS: KnowledgeArea[] = [
  {
    id: "governance", missionId: "decide", name: "Data Governance", short: "Governance",
    goal: "Exercise authority and control over data assets: who decides, who is accountable and how compliance with policy is checked.",
    domains: ["Ownership & Accountability", "Policy & Standards", "Tooling & Automation", "Culture & Literacy"],
    capabilities: ["Governance council and charter", "Data ownership and stewardship model", "Policy, standards and exception management", "Issue escalation and decision rights", "Data literacy and change management"],
    roles: ["Chief Data Officer", "Head of Data Governance", "Domain Data Owners", "Data Stewards"],
    artefacts: [A("gov-charter", "Governance charter", "Mandate, scope, bodies and decision rights."), A("gov-policy", "Data governance policy", "Top-level principles approved by the council."), A("gov-roles", "Role profiles (owner, steward, custodian)", "Responsibilities embedded in job descriptions."), A("gov-comms", "Communication and literacy plan", "How the programme engages business and IT.")],
    measures: ["% CDEs with a named owner", "% stewards with backup", "Open policy exceptions past expiry", "Council decisions taken within SLA"],
    policy: { title: "Data Governance Policy", statements: ["Every critical data element has one accountable business owner and a named steward.", "Data policies and standards are approved by the Data Governance Council and reviewed at least annually.", "Deviations from policy require a time-bound exception approved under the decision-rights matrix.", "Disputes about ownership or definitions are escalated through the defined path and resolved within 5 working days."] },
    activities: [ACT("Approve policies and standards", "r-cdo", ["r-hodg"], ["r-coo", "r-compliance-lead"], ["r-fin-owner", "r-sales-owner"]), ACT("Appoint owners and stewards", "r-hodg", ["r-fin-owner", "r-sales-owner"], ["r-cdo"], ["r-fin-steward"]), ACT("Monitor policy compliance", "r-hodg", ["r-dq-lead"], ["r-compliance-lead"], ["r-cdo"])],
  },
  {
    id: "architecture", missionId: "estate", name: "Data Architecture", short: "Architecture",
    goal: "Align data structures, flows and platforms with business strategy through an agreed enterprise data model and target architecture.",
    domains: ["Data Architecture"],
    capabilities: ["Enterprise / conceptual data model", "Target data architecture and roadmap", "Data flow and integration design", "Architecture review of new solutions"],
    roles: ["Data Architect", "Head of Data Governance", "Data Platform Custodian"],
    artefacts: [A("arc-edm", "Enterprise conceptual data model", "Shared view of key business entities and relationships."), A("arc-target", "Target data architecture", "Platforms, layers and principles to converge to."), A("arc-flows", "Data flow map", "System-to-system flows of critical data."), A("arc-review", "Architecture review checklist", "Gate for new solutions touching critical data.")],
    measures: ["% new solutions passing architecture review", "% critical flows documented", "Number of redundant data stores retired"],
    policy: { title: "Data Architecture Standard", statements: ["New solutions that create or consume critical data pass an architecture review before build.", "Critical data flows are documented in the data flow map and kept current.", "Each business entity has one designated system of record."] },
    activities: [ACT("Maintain enterprise data model", "r-architect", ["r-architect"], ["r-fin-steward", "r-sales-steward"], ["r-hodg"]), ACT("Review new solution designs", "r-architect", ["r-architect", "r-custodian"], ["r-hodg"], ["r-coo"])],
  },
  {
    id: "modeling", missionId: "estate", name: "Data Modeling & Design", short: "Modeling",
    goal: "Discover, analyse and represent data requirements as conceptual, logical and physical models with naming standards.",
    domains: ["Data Modeling & Design"],
    capabilities: ["Conceptual, logical and physical modelling", "Naming and modelling standards", "Model review and version control", "Model-to-glossary linkage"],
    roles: ["Data Architect", "Data Stewards", "Data Platform Custodian"],
    artefacts: [A("mod-standards", "Modelling and naming standards", "Conventions for entities, attributes, keys and abbreviations."), A("mod-logical", "Logical models for critical domains", "Implementation-independent models reviewed by stewards."), A("mod-repo", "Model repository with versions", "Models under version control with change history.")],
    measures: ["% critical domains with a reviewed logical model", "% physical attributes mapped to glossary terms"],
    policy: { title: "Data Modeling Standard", statements: ["Critical domains maintain reviewed logical models linked to approved glossary terms.", "Physical structures follow the naming standard; deviations are recorded.", "Model changes are versioned and reviewed by the domain steward."] },
    activities: [ACT("Produce logical models", "r-architect", ["r-architect"], ["r-fin-steward", "r-sales-steward"], ["r-custodian"]), ACT("Review model changes", "r-architect", ["r-custodian"], ["r-sc-steward"], ["r-hodg"])],
  },
  {
    id: "storage", missionId: "estate", name: "Data Storage & Operations", short: "Storage & Ops",
    goal: "Design, run and support stored data so it stays available, recoverable and performant through its lifecycle.",
    domains: ["Data Storage & Operations"],
    capabilities: ["Backup and recovery", "Retention and archiving", "Capacity and performance management", "Operational incident management"],
    roles: ["Data Platform Custodian", "Data Architect"],
    artefacts: [A("ops-retention", "Retention schedule", "How long each data class is kept and how it is disposed of."), A("ops-recovery", "Backup and recovery plan", "Recovery objectives and tested restore procedures."), A("ops-runbook", "Operational runbook", "Monitoring, incident and change procedures for data platforms.")],
    measures: ["% critical systems with a tested restore in the last 12 months", "Data past retention not yet disposed", "Platform availability vs target"],
    policy: { title: "Data Retention & Operations Standard", statements: ["Every data class has a retention period and disposal method in the retention schedule.", "Systems holding critical data test recovery at least annually.", "Operational incidents affecting critical data are logged and reviewed."] },
    activities: [ACT("Run backup and recovery tests", "r-custodian", ["r-custodian"], ["r-architect"], ["r-hodg"]), ACT("Apply retention and disposal", "r-hodg", ["r-custodian"], ["r-compliance-lead"], ["r-fin-owner"])],
  },
  {
    id: "security", missionId: "protect", name: "Data Security & Privacy", short: "Security",
    goal: "Protect data with classification, access control and privacy measures proportionate to its sensitivity.",
    domains: ["Data Security & Privacy"],
    capabilities: ["Data classification", "Role-based access and recertification", "Privacy by design and personal-data inventory", "Secure distribution of reports and extracts"],
    roles: ["Data Owners", "Data Platform Custodian", "Compliance Reporting Lead"],
    artefacts: [A("sec-class", "Classification scheme", "Public / Internal / Confidential / Restricted with handling rules."), A("sec-access", "Access recertification record", "Periodic owner review of who can access what."), A("sec-pii", "Personal-data inventory", "Where personal data lives, purpose and lawful basis.")],
    measures: ["% systems with classified data", "% access reviews completed on time", "Restricted data moved by manual flows"],
    policy: { title: "Data Classification & Access Policy", statements: ["All data is classified; the owner confirms the classification of their domain.", "Access to Confidential and Restricted data is role-based and recertified at least twice a year.", "Restricted data is not moved by manual extracts without an approved exception."] },
    activities: [ACT("Classify data", "r-fin-owner", ["r-fin-steward", "r-sales-steward"], ["r-compliance-lead"], ["r-custodian"]), ACT("Recertify access", "r-sales-owner", ["r-custodian"], ["r-compliance-lead"], ["r-hodg"])],
  },
  {
    id: "integration", missionId: "estate", name: "Data Integration & Interoperability", short: "Integration",
    goal: "Move and consolidate data across systems reliably, with controls that prove completeness and accuracy.",
    domains: ["Data Integration & Reporting"],
    capabilities: ["Integration patterns (batch, API, streaming)", "Interface contracts and data sharing agreements", "Reconciliation controls", "Source onboarding"],
    roles: ["Data Architect", "Data Platform Custodian", "DQ Lead"],
    artefacts: [A("int-contracts", "Interface / data contracts", "Schema, frequency, quality and owner for each interface."), A("int-recon", "Reconciliation control catalogue", "Checks that prove totals and counts match across hops."), A("int-onboard", "Source onboarding checklist", "Steps and approvals before a new source goes live.")],
    measures: ["% critical flows automated", "% critical flows with a reconciliation control", "Interfaces without a data contract"],
    policy: { title: "Data Integration Standard", statements: ["Flows carrying critical data have a data contract with a named owner.", "Every critical flow runs a reconciliation or validation control.", "Manual transfers of critical data are time-bound and tracked for automation."] },
    activities: [ACT("Onboard new sources", "r-hodg", ["r-architect", "r-custodian"], ["r-dq-lead"], ["r-sales-owner"]), ACT("Operate reconciliation controls", "r-dq-lead", ["r-custodian"], ["r-fin-steward"], ["r-fin-owner"])],
  },
  {
    id: "content", missionId: "estate", name: "Document & Content Management", short: "Documents",
    goal: "Control unstructured information (documents, contracts, records, e-mail) through its lifecycle, including records and legal holds.",
    domains: ["Document & Content"],
    capabilities: ["Records management and file plan", "Document lifecycle and versioning", "Legal hold and e-discovery", "Content taxonomy and search"],
    roles: ["Head of Data Governance", "Compliance Reporting Lead", "Data Platform Custodian"],
    artefacts: [A("doc-fileplan", "File plan / records classification", "Record series with retention and owners."), A("doc-hold", "Legal hold procedure", "How records are preserved when litigation or audit requires."), A("doc-taxonomy", "Content taxonomy", "Controlled vocabulary for tagging documents.")],
    measures: ["% record series with retention assigned", "Legal holds applied within 24h", "Documents in uncontrolled shares"],
    policy: { title: "Records & Content Policy", statements: ["Official records are stored in approved repositories under the file plan.", "Records follow the retention schedule unless a legal hold applies.", "Contracts and other key documents are versioned with a named owner."] },
    activities: [ACT("Maintain file plan", "r-hodg", ["r-compliance-lead"], ["r-fin-owner"], ["r-custodian"]), ACT("Apply legal holds", "r-compliance-lead", ["r-custodian"], ["r-hodg"], ["r-cdo"])],
  },
  {
    id: "mdm", missionId: "estate", name: "Reference & Master Data", short: "Ref & Master",
    goal: "Manage shared core data (customers, suppliers, products, entities) and code lists so every system uses one consistent version.",
    domains: ["Reference & Master Data"],
    capabilities: ["Golden record and matching / survivorship", "Reference code-list management", "Master data stewardship workflow", "Distribution to consuming systems"],
    roles: ["Customer Data Owner", "Supply Chain Data Steward", "Data Architect"],
    artefacts: [A("mdm-sor", "System-of-record register", "Authoritative source per master entity."), A("mdm-match", "Match and survivorship rules", "How duplicates are detected and merged."), A("mdm-codes", "Reference code-list register", "Owned code lists with change control.")],
    measures: ["Duplicate rate of customer and supplier records", "% code lists under change control", "Master records failing validation"],
    policy: { title: "Master & Reference Data Standard", statements: ["Each master entity has one system of record and one global identifier.", "Reference code lists have an owner and change through an approved request.", "Consuming systems take master data from the hub, not from local copies."] },
    activities: [ACT("Maintain golden records", "r-cust-owner", ["r-sc-steward", "r-sales-steward"], ["r-architect"], ["r-dq-lead"]), ACT("Change a reference code list", "r-hodg", ["r-fin-steward"], ["r-architect"], ["r-custodian"])],
  },
  {
    id: "bi", missionId: "estate", name: "Data Warehousing & BI", short: "DW & BI",
    goal: "Provide trusted, integrated data for reporting and analytics with certified datasets and clear report ownership.",
    domains: ["Data Warehousing & BI"],
    capabilities: ["Data warehouse / lakehouse layers", "Certified datasets and semantic layer", "Report inventory and ownership", "Self-service analytics guardrails"],
    roles: ["Data Platform Custodian", "Domain Data Owners", "Data Architect"],
    artefacts: [A("bi-inventory", "Report and dashboard inventory", "Each report with owner, audience and source datasets."), A("bi-certified", "Certified dataset catalogue", "Datasets approved for decision-making."), A("bi-selfservice", "Self-service guidelines", "Rules for publishing and sharing user-built analytics.")],
    measures: ["% key reports sourced from certified datasets", "Reports without an owner", "Duplicate KPI definitions"],
    policy: { title: "Reporting & Analytics Standard", statements: ["Board and statutory reports use certified datasets only.", "Every published report has an owner and a defined audience.", "KPIs are defined once in the glossary and reused by all reports."] },
    activities: [ACT("Certify a dataset", "r-fin-owner", ["r-custodian", "r-fin-steward"], ["r-dq-lead"], ["r-cdo"]), ACT("Publish a board report", "r-compliance-lead", ["r-custodian"], ["r-fin-owner"], ["r-cdo"])],
  },
  {
    id: "metadata", missionId: "know", name: "Metadata Management", short: "Metadata",
    goal: "Capture business, technical and operational metadata (glossary, catalogue, lineage) so data can be found, understood and trusted.",
    domains: ["Metadata & Glossary", "Lineage"],
    capabilities: ["Business glossary with term lifecycle", "Technical metadata catalogue", "End-to-end lineage and impact analysis", "Metadata quality and attestation"],
    roles: ["Head of Data Governance", "Data Stewards", "Data Architect"],
    artefacts: [A("meta-glossary", "Business glossary", "Approved terms with owner, steward and definitions."), A("meta-catalog", "Data catalogue", "Harvested technical metadata linked to terms."), A("meta-lineage", "Lineage for critical data elements", "Source-to-report lineage attested by owners.")],
    measures: ["Approved glossary terms", "% CDEs linked to an approved term", "Lineage coverage of critical CDEs", "Terms past review date"],
    policy: { title: "Metadata Standard", statements: ["Every CDE links to an approved glossary term with owner and steward.", "Term definitions are reviewed at least annually by the owner.", "Lineage of critical data elements is documented end to end and attested by the owner."] },
    activities: [ACT("Approve a glossary term", "r-hodg", ["r-fin-steward", "r-sales-steward"], ["r-architect"], ["r-cdo"]), ACT("Attest lineage", "r-hodg", ["r-custodian"], ["r-architect"], ["r-coo"])],
  },
  {
    id: "dq", missionId: "trust", name: "Data Quality", short: "Data Quality",
    goal: "Define, measure, monitor and improve data quality against agreed dimensions and tolerances, with a managed issue lifecycle.",
    domains: ["Data Quality", "Issue Management"],
    capabilities: ["DQ rule library across dimensions", "Profiling and monitoring", "Issue management with root cause", "DQ scorecards and reporting"],
    roles: ["DQ Lead", "Data Stewards", "Data Owners"],
    artefacts: [A("dq-rules", "DQ rule inventory", "Rules per CDE with dimensions and tolerances."), A("dq-scorecard", "DQ scorecard", "Pass rates and trends reported to governance forums."), A("dq-process", "Issue management procedure", "Lifecycle, severity, SLAs and escalation.")],
    measures: ["% CDEs covered by a DQ rule", "Open critical DQ issues", "Issues closed within SLA", "Rules below tolerance"],
    policy: { title: "Data Quality Standard", statements: ["Every CDE has at least one DQ rule with a tolerance agreed by its owner.", "Breaches are logged as issues with severity, owner and SLA.", "Root cause is recorded before an issue is closed."] },
    activities: [ACT("Define DQ rules and tolerances", "r-fin-owner", ["r-dq-lead", "r-fin-steward"], ["r-custodian"], ["r-hodg"]), ACT("Resolve DQ issues", "r-dq-lead", ["r-fin-steward", "r-custodian"], ["r-compliance-lead"], ["r-fin-owner"])],
  },
  {
    id: "ai", missionId: "protect", name: "AI Data Governance", short: "AI Data",
    goal: "Govern the data that trains and feeds AI systems: documentation, bias examination, consent and human oversight (EU AI Act Art. 10 for providers of high-risk systems; Art. 26 for deployers, including input data they control).",
    domains: ["AI Data Governance"],
    capabilities: ["AI system and dataset inventory", "Dataset documentation (datasheets)", "Bias examination and mitigation", "Model data monitoring and human oversight"],
    roles: ["AI Governance Liaison", "Data Owners", "Data Stewards"],
    artefacts: [A("ai-inventory", "AI system inventory with risk tier", "Every AI system with purpose, owner and risk class."), A("ai-datasheets", "Dataset datasheets", "Origin, preparation, assumptions and gaps per dataset."), A("ai-bias", "Bias examination record", "Tests performed, results and mitigation sign-off.")],
    measures: ["% AI datasets documented", "Datasets failing the bias screen", "High-risk systems with human oversight defined"],
    policy: { title: "AI Data Governance Standard", statements: ["Datasets used by AI systems are documented before use in production.", "High-risk AI datasets are examined for bias; mitigations are signed off by the owner.", "Changes to training data trigger a review of the affected AI systems."] },
    activities: [ACT("Document AI datasets", "r-ai-lead", ["r-sales-steward"], ["r-architect"], ["r-hodg"]), ACT("Sign off bias examination", "r-sales-owner", ["r-ai-lead"], ["r-compliance-lead"], ["r-cdo"])],
  },
  {
    id: "ethics", missionId: "protect", name: "Data Handling Ethics", short: "Ethics",
    goal: "Handle data in a way that is lawful, fair and respectful of people, not only technically permitted.",
    domains: ["Data Handling Ethics"],
    capabilities: ["Ethics principles and culture", "Review of significant data uses", "Ethical risk model", "Training and challenge of misleading uses"],
    roles: ["Chief Data Officer", "Head of Data Governance", "Compliance Reporting Lead"],
    artefacts: [A("eth-principles", "Data handling principles", "The principles Halvard holds itself to when collecting, combining and using data."), A("eth-risk", "Ethical risk model", "A consistent way to judge possible harm before a use is approved."), A("eth-reviews", "Ethics review procedure", "When a review is required, who signs it off and how residual risk is recorded.")],
    measures: ["Significant data uses with a completed ethics review", "Reviews older than 12 months still marked approved"],
    policy: { title: "Data Handling Ethics Policy", statements: ["Data is collected and used for a stated purpose that people would recognise as fair.", "Uses that profile people, automate decisions or combine data in new ways require a documented ethics review before go-live.", "Misleading presentation of data, hidden collection and unauthorised reuse are not acceptable, even when they are technically possible."] },
    activities: [ACT("Set ethics principles", "r-cdo", ["r-hodg"], ["r-compliance-lead"], ["r-coo"]), ACT("Review a significant data use", "r-hodg", ["r-compliance-lead"], ["r-ai-lead", "r-scientist"], ["r-cdo"])],
  },
  {
    id: "bigdata", missionId: "estate", name: "Big Data & Data Science", short: "Data Science",
    goal: "Get value from large and diverse data sources with the same care for origin, quality, rights and accountability as the rest of the estate.",
    domains: ["Big Data & Data Science"],
    capabilities: ["Data science strategy tied to business need", "Source selection and ingestion with rights recorded", "Hypothesis and experiment discipline", "Deployment and monitoring of models"],
    roles: ["Data Scientist", "AI Governance Liaison", "Data Architect", "Data Platform Custodian"],
    artefacts: [A("bd-strategy", "Data science strategy", "The questions, products and decisions the work is for, and how success is judged."), A("bd-sources", "Analytical source register", "Sources in use, with origin, rights, classification and quality notes."), A("bd-experiments", "Experiment and model register", "Hypotheses, methods, owners and the path from trial to production.")],
    measures: ["Production models with an owner and documented sources", "Sources ingested without a recorded right to use"],
    policy: { title: "Analytical Data Standard", statements: ["Analytical and data-science work uses only sources the organisation has a right to use, classified and retained like any other data.", "Every production model has an owner, documented sources and a monitoring path for drift and harm.", "Experimental data does not bypass quality, security or ethics controls."] },
    activities: [ACT("Agree the data science agenda", "r-scientist", ["r-ai-lead"], ["r-architect"], ["r-cdo"]), ACT("Ingest a new analytical source", "r-custodian", ["r-scientist"], ["r-architect", "r-hodg"], ["r-ai-lead"])],
  },
  {
    id: "change", missionId: "stick", name: "Change Management", short: "Change",
    goal: "Make the operating model real in people's work: a clear vision, a communication plan, visible wins and measured adoption.",
    domains: ["Change Management", "Culture & Literacy"],
    capabilities: ["Case for change and vision", "Guiding coalition of sponsors", "Communication plan across forums", "Adoption measurement and reinforcement"],
    roles: ["Chief Data Officer", "Head of Data Governance", "COO Delegate"],
    artefacts: [A("chg-vision", "Change vision and case", "A short description of why current ways of working are not enough and what will be different."), A("chg-comms", "Communication plan", "Audiences, messages, channels, owners and cadence."), A("chg-adoption", "Adoption measures", "How awareness, desire, knowledge, ability and reinforcement will be checked.")],
    measures: ["Communication activities delivered against the plan", "Average adoption checkpoint score"],
    policy: { title: "Data Change and Communication Standard", statements: ["Every material change to how data is governed has a named sponsor, a simple vision and a communication plan.", "Adoption is measured, not assumed, and obstacles that block the new behaviour are removed.", "Short-term wins are made visible so the change does not depend on a single announcement."] },
    activities: [ACT("Agree the change vision", "r-cdo", ["r-hodg"], ["r-coo"], ["r-fin-owner"]), ACT("Run the communication plan", "r-hodg", ["r-hodg"], ["r-cdo"], ["r-coo"])],
  },
];

export const ALL_ARTEFACTS: AreaArtefact[] = KNOWLEDGE_AREAS.flatMap((a) => a.artefacts);
