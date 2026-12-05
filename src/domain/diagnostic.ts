/**
 * Scenario diagnostic: situations with behaviourally anchored answers.
 * Scores 1–5 use the product's own level names (see practice.ts).
 */

import type { AssessmentQuestion, FixRoute } from "./types";
import type { MissionId } from "./missions";

export type EffortSize = "S" | "M" | "L";
export type Confidence = "low" | "medium" | "high";
export const CONFIDENCE: { id: Confidence; label: string }[] = [
  { id: "low", label: "Low confidence" },
  { id: "medium", label: "Medium confidence" },
  { id: "high", label: "High confidence" },
];

export interface DiagnosticDef extends AssessmentQuestion {
  missionId: MissionId;
  title: string;
  /** What to do next, as an action (shown in the 90-day plan). */
  action: string;
  situation: string;
  impact: number;
  effort: EffortSize;
  inQuick: boolean;
  fix: { to: FixRoute; tab?: string };
  /** Previous question ids whose scores are used when upgrading older models. */
  legacyIds: string[];
}

const L = (a: string, b: string, c: string, d: string, e: string): AssessmentQuestion["levels"] => [a, b, c, d, e];

export const DIAGNOSTIC: DiagnosticDef[] = [
  {
    id: "d-dispute", missionId: "decide", title: "A disputed board figure", action: "Name an owner for each board figure and agree how a disputed figure is settled against evidence", inQuick: false, impact: 5, effort: "M",
    fix: { to: "/design", tab: "roles" }, legacyIds: ["q1"],
    situation: "A KPI on the board pack is disputed in the Monday leadership meeting. What happens?",
    levels: L(
      "The room argues. Nobody is clearly accountable for the number, and the pack is often reissued after the meeting.",
      "Someone from the data office is asked to look into it. The follow-up depends on who is free that week.",
      "A named owner is contacted, a standard issue is logged, and a corrected figure or an explanation is promised to a deadline.",
      "Ownership, a quality rule and a source-to-report path are already in place, so the dispute is settled against evidence before the next pack.",
      "Disputes of this kind are rare. When they occur, the owner reviews the rule and the path, and the operating model is adjusted if the same failure could happen again.",
    ),
  },
  {
    id: "d-owner", missionId: "decide", title: "Who can change a definition", action: "Write down who may change a business definition, and who they must consult", inQuick: true, impact: 5, effort: "S",
    fix: { to: "/design", tab: "rights" }, legacyIds: ["q1", "q2"],
    situation: "A plant manager wants to change what 'on-time delivery' means for next quarter's targets. Who can decide?",
    levels: L(
      "Anyone with a spreadsheet can change it. Different teams already use different meanings.",
      "The manager asks a colleague who 'looks after data'. There is no written decision right.",
      "A named owner must approve the change. The request is informal (email or a meeting) but it is clear who signs.",
      "A documented decision right names the owner and an escalation path. The glossary is updated once the change is approved.",
      "The change is assessed for downstream reports, approved under the decision right, and the new meaning is published with an effective date.",
    ),
  },
  {
    id: "d-rights", missionId: "decide", title: "A contested policy exception", action: "Name one role that approves policy exceptions, with a time limit, and log every exception", inQuick: false, impact: 4, effort: "S",
    fix: { to: "/design", tab: "rights" }, legacyIds: ["q3", "q4"],
    situation: "Two functions both claim they can approve a policy exception that lets a report go out below its quality threshold. What happens?",
    levels: L(
      "The louder voice wins, or the report simply goes out. There is no record of the exception.",
      "An email thread eventually names a senior person. The decision is hard to find later.",
      "A single accountable role is written down. Exceptions are logged, even if the log is a shared sheet.",
      "A workflow with a named owner, a time limit and an escalation path is used every time.",
      "Exceptions are rare, expire automatically, and are reviewed so the policy itself can be improved.",
    ),
  },
  {
    id: "d-quality", missionId: "trust", title: "Two versions of the same number", action: "Put a quality rule and a tolerance on the figures leaders rely on, and open an issue when one is missed", inQuick: true, impact: 5, effort: "M",
    fix: { to: "/dq-issues" }, legacyIds: ["q9", "q10"],
    situation: "This week's sales forecast is 8% away from last week's 'same' number, with no change in the business. What happens next?",
    levels: L(
      "Teams pick the number they prefer. There is no agreed rule for what 'right' looks like.",
      "A specialist re-runs the extract and offers a view. Thresholds, if they exist, live in someone's head.",
      "A quality rule and a tolerance exist for this figure. An issue is opened when the tolerance is missed.",
      "The rule fires automatically, the owner is notified, and the figure is held or annotated until it is explained or fixed.",
      "The same class of break is uncommon. Rules, tolerances and owners are reviewed from the pattern of breaks, not only from each incident.",
    ),
  },
  {
    id: "d-issue", missionId: "trust", title: "A quality issue that will not close", action: "Give every quality issue an owner, a severity and a due date, and make overdue ones visible", inQuick: false, impact: 4, effort: "S",
    fix: { to: "/dq-issues" }, legacyIds: ["q11", "q12"],
    situation: "A critical quality issue has been open for three weeks and the next close is on Friday. Who is chasing it, and what happens at the deadline?",
    levels: L(
      "It lives in a personal inbox or a hallway conversation. There is no shared log and no deadline.",
      "It is on a list, but severity, owner and due date are informal. Chasing depends on memory.",
      "A shared issue log has a named owner, a severity and a due date. Overdue items are visible.",
      "SLAs, escalation and a validation step before close are applied consistently. Friday's close has a clear go / no-go.",
      "Chronic issues are rare. Recurring root causes are removed, and overdue critical items automatically reach the accountable executive.",
    ),
  },
  {
    id: "d-certify", missionId: "trust", title: "Is this dataset safe for the close?", action: "Agree a checklist a dataset must pass before it feeds the close, and name who signs it off", inQuick: false, impact: 4, effort: "M",
    fix: { to: "/dq-issues" }, legacyIds: ["q9", "q33"],
    situation: "Finance asks whether a warehouse dataset is safe to use in the monthly close. How do you answer?",
    levels: L(
      "Nobody can give a confident yes or no. People use whatever they used last month.",
      "A specialist offers a verbal assurance based on recent experience.",
      "There is a written checklist (definition, quality, freshness). Certification is manual and occasional.",
      "Critical datasets used in the close are certified against agreed evidence, with a named sign-off and a review date.",
      "Certification is current by default. A dataset that fails its checks cannot be used in the close without a recorded exception.",
    ),
  },
  {
    id: "d-glossary", missionId: "know", title: "Two meanings of 'active customer'", action: "Agree one owned definition for each priority business term and publish it in the glossary", inQuick: false, impact: 4, effort: "M",
    fix: { to: "/catalog" }, legacyIds: ["q5"],
    situation: "Two reports both talk about 'active customers' and the totals do not match. How is that resolved?",
    levels: L(
      "Each team keeps its own meaning. The difference is rediscovered in every meeting.",
      "Someone maintains a spreadsheet of terms, but it is incomplete and not used at report design time.",
      "A shared glossary exists for priority terms. An owner can be asked to settle the definition, though the process is slow.",
      "The term has an approved definition, an owner and a steward. Reports are expected to use the approved meaning or declare a variant.",
      "Approved terms are linked to the fields and reports that use them. A conflicting use is caught before the report is published.",
    ),
  },
  {
    id: "d-lineage", missionId: "know", title: "Which reports break if we change a source?", action: "Document the source-to-report flow behind each critical figure", inQuick: false, impact: 5, effort: "L",
    fix: { to: "/catalog" }, legacyIds: ["q7", "q8"],
    situation: "A director asks: if we change how supplier lead time is calculated, which reports and decisions are affected? How do you find out?",
    levels: L(
      "We do not really know. People find out when a number looks wrong after the change.",
      "A specialist can draw a diagram from memory for one or two well-known reports.",
      "Key flows for critical figures are documented, including some manual steps, and can be shown on request.",
      "Lineage for critical figures is maintained and used in change impact. Owners attest that it is still true.",
      "Impact can be answered quickly, including downstream reports. Changes are not released until affected owners have been told.",
    ),
  },
  {
    id: "d-meta", missionId: "know", title: "A table nobody can explain", action: "Describe new tables and link them to a business term before they are widely used", inQuick: false, impact: 3, effort: "M",
    fix: { to: "/catalog" }, legacyIds: ["q6"],
    situation: "A new warehouse table appears in production with no documented meaning. What happens?",
    levels: L(
      "It is used if someone finds it. There is no expectation that new data is described.",
      "A documentation request is raised. It may sit until a project needs the table.",
      "New structures are expected to be described and linked to a business term before they are widely used.",
      "Harvesting and a catalogue workflow catch undescribed structures. Stewards complete the meaning to a deadline.",
      "Undescribed critical data cannot be published. Catalogue quality is a measured part of how platforms are run.",
    ),
  },
  {
    id: "d-access", missionId: "protect", title: "Access that should already have been removed", action: "Have owners recertify access to sensitive files on a fixed cycle, and remove leavers' access", inQuick: false, impact: 5, effort: "M",
    fix: { to: "/configure", tab: "controls" }, legacyIds: ["q21", "q22"],
    situation: "Someone who left last month can still download the customer file. How would you know, and how is access removed?",
    levels: L(
      "We would probably hear by accident. Access is granted locally and rarely reviewed.",
      "IT can revoke an account if they are told. There is no regular check by the data owner.",
      "Owners recertify access to sensitive files on a stated cycle, even if the recertification is still a spreadsheet.",
      "Joiners, movers and leavers update access automatically where possible, and owners recertify the remainder on time.",
      "Access to sensitive data is current by default. Failed or late recertification is visible to the accountable owner and is treated as an incident.",
    ),
  },
  {
    id: "d-ethics", missionId: "protect", title: "A new way of scoring suppliers", action: "Review significant new uses of data before go-live: purpose, data used and risks to those affected", inQuick: true, impact: 5, effort: "M",
    fix: { to: "/protect" }, legacyIds: ["q35", "q36"],
    situation: "A team wants to score suppliers using a blend of internal performance and a purchased risk list, and to use the score in award decisions. What happens before they go live?",
    levels: L(
      "They go live if the project sponsor is happy. There is no review of fairness, consent or hidden use.",
      "Someone in the data office or legal is copied on an email. Advice is informal and easy to set aside.",
      "A review is expected for significant uses. The team writes down the purpose, the data used and the main risks to suppliers.",
      "A recorded review with a named owner must be completed. Mitigations are agreed before the score can affect awards.",
      "Reviews are routine and revisited. Uses that would surprise a supplier or a customer are challenged, changed or stopped.",
    ),
  },
  {
    id: "d-ai", missionId: "protect", title: "A model that treats two regions differently", action: "Document each model's training data and name who can pause a release", inQuick: false, impact: 4, effort: "M",
    fix: { to: "/configure", tab: "ai" }, legacyIds: ["q23", "q24"],
    situation: "A demand-forecasting model starts treating two similar regions very differently. Who looks at the training data, and who can pause the rollout?",
    levels: L(
      "The model is a black box owned by the project team. There is no agreed way to pause it.",
      "A data scientist can inspect the inputs if asked. Stopping a rollout needs an ad-hoc escalation.",
      "The training data is documented (origin, preparation, known gaps) and a named owner can pause a release.",
      "A bias or fairness screen is run before release. Material issues require a recorded mitigation and a second signature.",
      "Monitoring continues after release. Drift or unfair outcomes automatically raise an issue and can suspend use until the owner decides.",
    ),
  },
  {
    id: "d-master", missionId: "estate", title: "The same supplier, three codes", action: "Nominate a system of record for each master entity, with a process for creates, merges and retires", inQuick: false, impact: 4, effort: "L",
    fix: { to: "/design", tab: "rights" }, legacyIds: ["q19", "q20"],
    situation: "The same supplier exists under three codes in three systems, and spend is being under-reported. How is a single trusted record created and kept?",
    levels: L(
      "Each system keeps its own list. Finance reconciles by hand at period end.",
      "A 'best' list is compiled occasionally, then drifts as soon as a new supplier is created.",
      "There is a nominated system of record and a request process for creates, merges and retires, even if it is still partly manual.",
      "Matching and survivorship rules are agreed, changes are controlled, and downstream systems consume the trusted record.",
      "Duplicates are uncommon. New sources cannot create a conflicting record, and quality of the trusted list is measured.",
    ),
  },
  {
    id: "d-restore", missionId: "estate", title: "Monday morning, the platform is down", action: "Write a recovery plan for each critical system and test a restore, with a named custodian", inQuick: false, impact: 5, effort: "M",
    fix: { to: "/missions" }, legacyIds: ["q29", "q30"],
    situation: "The operations platform is unavailable on a Monday morning. Can the critical data be restored, and how do you know the last test worked?",
    levels: L(
      "We hope the backup ran. Nobody can point to a recent, successful restore of the critical data.",
      "Backups exist. A restore has been tried once, but the evidence is informal and may be out of date.",
      "Critical systems have a recovery plan and a tested restore within the last year, with a named custodian.",
      "Restore tests are scheduled, evidenced and reviewed. Recovery objectives for critical data are known to the owner.",
      "Restore tests pass against the recovery objective. Failures are treated as incidents, and customers of the data are told if a window is missed.",
    ),
  },
  {
    id: "d-integrate", missionId: "estate", title: "A new plant system joining the estate", action: "Require new sources of critical data to pass a review and use the agreed codes", inQuick: false, impact: 4, effort: "L",
    fix: { to: "/design" }, legacyIds: ["q13", "q14", "q25"],
    situation: "A new plant system needs to feed the same product codes to sales and finance. How does that land in production?",
    levels: L(
      "The plant team builds a one-off extract. Sales and finance each tidy it in their own way.",
      "Architecture or the data office hears about it late and tries to tidy the interface after go-live.",
      "New sources that feed critical data are expected to go through a review and use agreed product codes.",
      "An onboarding path covers the model, the codes, quality checks and a reconciliation control before go-live.",
      "New sources cannot go live against critical reports until the review, the codes and the controls are in place and owned.",
    ),
  },
  {
    id: "d-sponsor", missionId: "stick", title: "Last quarter's operating model, today's work", action: "Name a visible sponsor, plan the communication and check adoption in the priority units", inQuick: false, impact: 4, effort: "M",
    fix: { to: "/change" }, legacyIds: ["q39", "q17"],
    situation: "The council approved a new operating model last quarter. How do people actually work differently today?",
    levels: L(
      "The document was circulated. Day-to-day work looks the same, and nobody is measuring otherwise.",
      "A few teams close to the data office have changed. The rest have not been reached.",
      "A sponsor is visible, a communication plan exists, and adoption is being checked in the priority units.",
      "Adoption is measured at each stage (awareness through to habit). Weak stages have a specific action, not another email.",
      "The new way of working is the default in the units that matter. Reinforcement (recognition, objectives, tools) keeps it from slipping.",
    ),
  },
  {
    id: "d-comms", missionId: "stick", title: "Stewards who have not heard the new rules", action: "Write down audiences, messages, channels and owners, and give each priority group an activity", inQuick: false, impact: 3, effort: "S",
    fix: { to: "/change" }, legacyIds: ["q39", "q18"],
    situation: "Stewards in the plants have not heard about the new quality rules. What is the plan to reach them?",
    levels: L(
      "There is no plan. People are expected to read a portal or a packed inbox.",
      "A single all-hands or a newsletter was sent. Attendance and understanding were not checked.",
      "Audiences, messages, channels and owners are written down. Priority groups have a named activity.",
      "The plan is being delivered and tracked. Missed audiences are followed up, not marked as done.",
      "Communication is routine and two-way. Stewards can say what changed, and their feedback adjusts the rules and the plan.",
    ),
  },
  {
    id: "d-measure", missionId: "stick", title: "Is the programme actually working?", action: "Pick a few outcome measures (ownership, quality, adoption) and give each an owner", inQuick: false, impact: 3, effort: "S",
    fix: { to: "/configure", tab: "kpis" }, legacyIds: ["q16", "q40"],
    situation: "The CDO is asked whether the programme is working. Which numbers do you show, and who owns them?",
    levels: L(
      "We tell a story. There are no agreed measures for the programme itself.",
      "A few activity counts exist (meetings held, documents written). They do not show whether work has changed.",
      "A small set of outcome measures exists (ownership, quality, adoption). Some are still updated by hand.",
      "Outcome measures have owners, targets and a regular review. They drive the next 90 days of work.",
      "Measures are trusted enough to change funding and priorities. When a measure turns, a named owner already has an action.",
    ),
  },
];

export const QUICK_IDS = DIAGNOSTIC.filter((q) => q.inQuick).map((q) => q.id);

export const diagnosticById = (id: string) => DIAGNOSTIC.find((q) => q.id === id);

export const questionsForMission = (id: string) => DIAGNOSTIC.filter((q) => q.missionId === id);

/** Average legacy answers onto a new question id. */
export function mapLegacyAnswers(oldAnswers: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!oldAnswers) return out;
  for (const q of DIAGNOSTIC) {
    if (typeof oldAnswers[q.id] === "number") { out[q.id] = oldAnswers[q.id]!; continue; }
    const vals = q.legacyIds.map((id) => oldAnswers[id]).filter((n): n is number => typeof n === "number");
    if (vals.length) out[q.id] = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  }
  return out;
}

export function mapLegacyTargets(oldTargets: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!oldTargets) return out;
  // Already keyed by mission id.
  for (const q of DIAGNOSTIC) {
    if (typeof oldTargets[q.missionId] === "number") out[q.missionId] = oldTargets[q.missionId]!;
  }
  if (Object.keys(out).length) return out;
  // Older models keyed targets by theme name on each question's first legacy domain... handled in seed upgrade via knowledge domains.
  return out;
}
