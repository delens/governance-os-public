/**
 * Plain-language help for first-time users: the three-step journey, a short intro per page,
 * and a glossary. Static text only; nothing here calls a service.
 */

export type JourneyPhase = "diagnose" | "design" | "plan";

export const PHASES: { id: JourneyPhase; n: number; title: string; verb: string; produces: string; blurb: string }[] = [
  {
    id: "diagnose", n: 1, title: "Diagnose", verb: "See where you stand",
    produces: "A maturity picture and a short list of where to start",
    blurb: "Optionally assess your own company in three short situations. No right answers.",
  },
  {
    id: "design", n: 2, title: "Design", verb: "Decide who does what",
    produces: "An operating model: roles, owners, decision rights, controls and measures",
    blurb: "Name the owners, set decision rights, define the controls and the numbers you will track.",
  },
  {
    id: "plan", n: 3, title: "Plan", verb: "Test it and write it down",
    produces: "A stress-tested model, a 90-day plan and a document you can circulate",
    blurb: "Run pressure scenarios, fix the weak spots and export the plan.",
  },
];

export const VALUE_LINE = "Governance OS helps you work out who owns your company's data, how decisions about it get made, and what to do first.";

export interface PageGuide {
  phase: JourneyPhase | "home" | "help";
  /** What this page is for (shown first; keep to one or two lines). */
  purpose: string;
  /** Purpose shown instead when the person works in their own model (not the demo). */
  ownPurpose?: string;
  /** Shown instead of ownPurpose once the own model has people, data or systems in it. */
  ownStartedPurpose?: string;
  /** What to do here. */
  todo: string;
  /** What you get out of it. */
  get: string;
  /** Optional framework ids from src/domain/frameworks.ts, shown under Learn more. */
  refs?: string[];
}

/** Terms written as [[id]] or [[id|label]] become hover definitions. */
export const PAGE_GUIDE: Record<string, PageGuide> = {
  "/overview": {
    phase: "home",
    purpose: "Governance OS helps a data leader decide who owns what, check that it works and show the board where things stand. You are in the Halvard Group demo, a made-up manufacturer already filled in, so you can see the result before assessing your own company.",
    ownPurpose: "This is your own model. It starts empty: answer the diagnostic, name your roles and add the data that matters most, and this page fills in as you go.",
    ownStartedPurpose: "This is your own model, saved in this browser. Follow the biggest gap below or open a page from the left menu; the figures update as you add to the model.",
    todo: "Read the snapshot, follow the biggest gap, or open a page from the left menu. When you want a picture of your own company, use Assess your own company (three short situations).",
    get: "A clear starting point, without a questionnaire in the way.",
    refs: ['iso-38505']
  },
  "/assess": {
    phase: "diagnose",
    purpose: "Optional. Three short workplace situations (or the longer set) to sketch how governance works in your company today.",
    todo: "Open each situation and pick the behaviour closest to what actually happens. Nothing is right or wrong.",
    get: "A simple score per outcome and a short list of where to start.",
  },
  "/missions": {
    phase: "design",
    purpose: "Six outcomes a good setup must deliver, and how far this model has got on each.",
    todo: "Open a mission and open an item to see what it means and what proves it. Tick the done-when points and link evidence; then it waits for a second person to approve it or send it back. Weak missions are red.",
    get: "A progress view per mission, with a plain guide, an evidence check and a review for every item.",
    refs: ['iso-38505']
  },
  "/design": {
    phase: "design",
    purpose: "Who is in charge of what: bodies, roles and who may decide.",
    todo: "Fill the roles, the [[raci]] table and the [[decision-rights]]. Vacant roles show in red.",
    get: "A structure with an owner for every process and decision.",
    refs: ['iso-38505', 'gdpr']
  },
  "/configure": {
    phase: "design",
    purpose: "Turn the structure into daily routines you can run and measure.",
    todo: "Check the workflows and deadlines, then the [[dq-rule]]s, [[control]]s and [[kpi]]s. Link unassigned measures to a mission here.",
    get: "Procedures with owners, plus the numbers you will report on.",
    refs: ['iso-25012', 'iso-8000']
  },
  "/catalog": {
    phase: "design",
    purpose: "Agree what key data means and where it comes from.",
    todo: "Add business terms, then check the [[lineage]] of each [[cde]].",
    get: "One shared meaning for each key term and a map of how figures travel.",
    refs: ['gdpr', 'iso-25012', 'iso-8000', 'nis2']
  },
  "/registers": {
    phase: "design",
    purpose: "The lists a data office is asked to keep, in three groups: shared data (master data, code lists, data contracts), privacy and records (records of processing, retention, policies and standards) and proof (certified reports, policy exceptions, batch and lot traceability, and the change log that records every edit).",
    todo: "Give every entry an owner, link it to the systems that carry it, and close the gaps the badges show: overdue reviews, disposal without evidence, reports without a valid certificate, flows without an agreed contract.",
    get: "Fewer duplicates, codes that mean the same everywhere, a GDPR Article 30 record and retention schedule tied to real systems, and reports you can stand behind.",
    refs: ['gdpr', 'iso-8000']
  },
  "/dq-issues": {
    phase: "design",
    purpose: "A single list of data problems, each with an owner and a deadline.",
    todo: "Log an issue, then move it along: triage, assign, fix, check, close.",
    get: "Open problems you can chase, with age and severity.",
    refs: ['iso-25012', 'iso-8000']
  },
  "/protect": {
    phase: "design",
    purpose: "Check sensitive data and new uses, including AI, before they go live.",
    todo: "Record each review that is needed and screen datasets planned for AI.",
    get: "A register of reviews and a list of data that is safe to use.",
    refs: ['gdpr', 'ai-act', 'iso-42001']
  },
  "/ai-rules": {
    phase: "design",
    purpose: "For each AI source — data people might feed into an AI tool — decide what is allowed, who owns that, and under what conditions.",
    todo: "Add or edit a source using the lists (systems, owners, approved tools, risk band). Fix the gaps below the matrix. Open Learn more on the primer for a short EU AI Act summary.",
    get: "One clear, checked rule per source, not a free-text form.",
    refs: ['ai-act', 'gdpr', 'iso-42001']
  },
  "/change": {
    phase: "design",
    purpose: "A model only works if people use it. Plan how you will bring them along.",
    todo: "Add the messages you will send, and score each adoption checkpoint from 1 to 5.",
    get: "A communication plan and a view of where adoption is stuck.",
    refs: ['iso-38505']
  },
  "/roadmap": {
    phase: "plan",
    purpose: "A plan built from the gaps found so far: first, next and later.",
    todo: "Read the phases, then open the Policy library for ready-to-edit drafts.",
    get: "A phased roadmap and policy drafts that update as the model changes.",
  },
  "/simulate": {
    phase: "plan",
    purpose: "A run plays a pressure situation against your current roles, workflows and decision rights, then scores where the model holds and where it breaks.",
    todo: "Pick a scenario and, at each branch, choose how your team would react.",
    get: "A score and the bottlenecks in who is accountable.",
  },
  "/validate": {
    phase: "plan",
    purpose: "An automatic review that finds weak spots in your model.",
    todo: "Start with the red Critical items. Use Apply fix where it is offered.",
    get: "A health score and a ranked list of what to improve.",
    refs: ['iso-38505']
  },
  "/implement": {
    phase: "plan",
    purpose: "The operating model as one document you can share.",
    todo: "Read it, then print it or save it as a PDF.",
    get: "A blueprint generated from your current model.",
  },
  "/export": {
    phase: "plan",
    purpose: "Move your model in or out as a file. Keep a copy or move it to another computer, no account needed.",
    todo: "Download the file, or open one you saved earlier. The same actions are in the ⋯ menu at the top: Save to file and Open from file.",
    get: "A backup file you can restore later.",
  },
  "/report": {
    phase: "plan",
    purpose: "One printable document for the steering committee: where governance stands, the top gaps, owners, issues, AI usage rules, open decisions and the next 90 days.",
    todo: "Check the figures, then use Print or save as PDF and send the file.",
    get: "A report you can circulate before the council meets.",
    refs: ["ai-act", "gdpr"],
  },
  "/glossary": {
    phase: "help",
    purpose: "Plain-English meanings for the terms used in this app.",
    todo: "Search or browse. Hover over dotted words anywhere for a quick definition.",
    get: "A shared vocabulary you can use with colleagues.",
  },
};

export interface GlossaryEntry {
  id: string;
  term: string;
  /** Short form shown in hovers. */
  short: string;
  /** Longer plain explanation with an example. */
  more: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  { id: "data-governance", term: "Data governance", short: "Agreeing who owns data, who decides about it and how it is looked after.", more: "Example: when two reports show different revenue, governance says who decides which one is right." },
  { id: "operating-model", term: "Operating model", short: "How your governance team is organised and who does what, day to day.", more: "It covers the groups, the roles, the decision rules and the routines." },
  { id: "mission", term: "Mission", short: "One of six outcomes governance has to deliver, such as trusting the data or knowing your data.", more: "Missions group the work by the result you want, not by technical topic." },
  { id: "maturity", term: "Maturity", short: "How reliably a practice works, from Ad hoc (1) to Leading (5).", more: "Ad hoc means it depends on who is around. Working means there is an agreed way. Leading means you improve it on purpose." },
  { id: "governance-body", term: "Governance body", short: "A standing group that makes governance decisions, such as a data council.", more: "Each body has members and a meeting rhythm." },
  { id: "data-owner", term: "Data owner", short: "The senior business person accountable for one area of data.", more: "Example: the finance director owns finance data. They decide on definitions and who may use it." },
  { id: "data-steward", term: "Data steward", short: "The person who looks after the data day to day: definitions, fixes, checks.", more: "Stewards do the hands-on work for the owner." },
  { id: "data-custodian", term: "Data custodian", short: "The technical team that runs the systems where the data lives.", more: "They keep the data safe and available. The business owner stays accountable." },
  { id: "raci", term: "RACI", short: "A table showing for each task who does it (R), who is accountable (A), who is consulted (C) and who is informed (I).", more: "Each task should have exactly one A. Click a cell on the RACI tab to change it." },
  { id: "decision-rights", term: "Decision rights", short: "Who is allowed to decide what, and who they escalate to.", more: "Example: only the Head of Governance can approve a new definition for a critical figure." },
  { id: "escalation", term: "Escalation", short: "Passing a decision or problem up to the next person when it is stuck or too big.", more: "Good models say who, and by when." },
  { id: "sla", term: "SLA", short: "A promised time limit for a step, for example 24 hours to review a request.", more: "If the time runs out, the item escalates." },
  { id: "cde", term: "Critical data element (CDE)", short: "A piece of data the business cannot run without, such as customer address or unit price.", more: "These get the most attention: an owner, a definition and quality checks." },
  { id: "glossary-term", term: "Business glossary", short: "The agreed list of what your business words mean.", more: "Example: what exactly counts as an active customer." },
  { id: "catalogue", term: "Data catalogue", short: "An index of your systems and data, so people can find what exists.", more: "Think of it as a library catalogue for data." },
  { id: "metadata", term: "Metadata", short: "Facts about data: what it means, who owns it, where it came from, how fresh it is.", more: "It is data about the data." },
  { id: "lineage", term: "Lineage", short: "The path a figure takes from the source system to the report it appears in.", more: "When a number looks wrong, lineage tells you where to look." },
  { id: "dq-rule", term: "Data quality (DQ) rule", short: "An automatic check on data, for example country must not be blank.", more: "Rules are linked to critical data elements so failures have an owner." },
  { id: "dq-issue", term: "Data quality issue", short: "A logged problem with data, with an owner, a severity and a deadline.", more: "Issues move from logged to closed." },
  { id: "tolerance", term: "Tolerance", short: "How much error is acceptable before action is needed.", more: "Example: up to 1% of records can have a missing postcode. In the rule library this is the minimum level for a CDE." },
  { id: "dq-levels", term: "Target, acceptable and minimum", short: "Three pass-rate levels for a quality rule, agreed with the business owner. Defaults: 99%, 97.5% and 95%.", more: "Green at or above acceptable (on target at or above the target), amber below acceptable, red below the minimum. A CDE can have its own levels." },
  { id: "business-rule", term: "Business rule (data quality)", short: "What good data means, in words the business owner signs, for example every order has a known customer.", more: "It has a business owner and target, acceptable and minimum levels. Its result is the weakest result of the technical rules that implement it." },
  { id: "technical-rule", term: "Technical rule (data quality)", short: "The check that runs on a field in a system, for example sales_order.sold_to_id exists in the customer master.", more: "It has an expression, a system and a technical owner, and implements one business rule." },
  { id: "control", term: "Control", short: "A routine check that stops or catches a problem.", more: "Example: a monthly review that every critical figure still has an owner." },
  { id: "kpi", term: "KPI", short: "A number you track to see whether governance is working.", more: "Example: share of critical data elements with a named owner." },
  { id: "ai-data-rule", term: "AI data usage rule", short: "A written decision on whether, and how, AI tools may use one source of company data.", more: "Example: shared mailboxes may only be used with the company's own AI tool, for summaries, with a person checking every reply." },
  { id: "ai-permission", term: "AI permission", short: "The decision for a source: Allowed, Allowed if anonymised, Internal AI tools only, or Not allowed.", more: "No decision yet is a gap. If you are unsure, start with Not allowed and open it up later." },
  { id: "sensitivity", term: "Data sensitivity", short: "How much harm it could do if the data leaked or was misused: Public, Internal, Confidential or Personal data.", more: "The more sensitive the data, the tighter the AI rule should be." },
  { id: "personal-data", term: "Personal data", short: "Anything about an identifiable person, such as a name, an email address or an order history.", more: "It needs the strictest AI rule. Ask your privacy lead what applies in your countries." },
  { id: "anonymised", term: "Anonymised data", short: "Data with names and other identifying details removed, so nobody can be recognised.", more: "Swapping a name for a code is not enough if the code can be looked up." },
  { id: "approved-ai-tools", term: "Approved AI tools", short: "The AI tools the company has checked and lets people use with a given source.", more: "Keep the list short and name the exact tool, not just 'AI'." },
  { id: "prompt-log", term: "Prompt and output log", short: "A record of what was typed into an AI tool and what it answered.", more: "It lets you check later what data was shared and by whom." },
  { id: "certification", term: "Certification", short: "A formal sign-off that a dataset or report meets the agreed standard.", more: "Certified data can be used for decisions without extra checking." },
  { id: "master-data", term: "Master data", short: "The core records everything else refers to, such as customers, products and suppliers.", more: "Keeping one clean record per customer avoids duplicates across systems." },
  { id: "retention", term: "Retention", short: "How long data is kept before it is deleted.", more: "Rules often differ by type of data and country." },
  { id: "stress-test", term: "Stress-test", short: "Running your model through a tough scenario on paper to see where it breaks.", more: "Example: a supplier data error found on the day of an audit." },
  { id: "blueprint", term: "Blueprint", short: "The full operating model written as one document you can share.", more: "Generated from your current model, so it is always up to date." },
  { id: "quick-win", term: "Quick win", short: "A fix that takes little effort and clearly improves the score.", more: "Some weak spots have a one-click fix." },
  { id: "health-score", term: "Model health", short: "A 0 to 100 score for how many weak spots your model has. Higher is better.", more: "It counts open weak spots by how serious they are." },
  { id: "org-model", term: "Organisation model", short: "How the governance office relates to business units: centralised, replicated, federated or hybrid.", more: "Federated means a central team sets common rules and units own their data." },
  { id: "vacant", term: "Vacant role", short: "A role you have marked as unfilled.", more: "Starter roles wait for a person until you assign someone, or mark the post vacant if it is deliberately empty. Vacant accountable roles are flagged because nobody can be held to account." },
  { id: "ai-source", term: "AI source", short: "A store of company data that people might feed into an AI tool — a mailbox, a file set or a system.", more: "AI data rules record, source by source, whether that is allowed, who owns the decision and under what conditions." },
  { id: "eu-ai-act", term: "EU AI Act", short: "The EU's risk-based law on AI systems (Regulation (EU) 2024/1689).", more: "It groups uses as prohibited, high-risk, limited / transparency or minimal, and sets duties for providers and deployers. Dates are staged: most rules apply since 2 August 2026, high-risk duties from 2 December 2027 or 2 August 2028. This app offers a short primer, not legal advice." },
  { id: "ropa", term: "Record of processing", short: "A GDPR Article 30 record of how an organisation uses personal data: purposes, categories, recipients and safeguards.", more: "Flagging that a catalogue system holds personal data is a start, not a complete record." },
  { id: "iso-25012", term: "ISO/IEC 25012", short: "An international data-quality model with 15 characteristics, including accuracy, completeness, consistency and currentness.", more: "This app also uses common complements such as uniqueness and validity. See Learn more on Controls & KPIs and Quality." },
  { id: "nis2", term: "NIS2", short: "The EU directive on cybersecurity of network and information systems, applied through national law from 18 October 2024.", more: "Manufacturers and distributors in the listed sectors may be in scope once they are medium-sized: 50 or more staff, or turnover and balance sheet both above EUR 10 million. The systems tab records your assessment; it is not a legal determination. For each system you mark as possibly in scope, the app asks the short Article 21 list: access control and MFA, backup and restore, vulnerability handling, encryption, incident handling and supplier security, plus when each supplier's security was last reviewed. The incident register tracks the three reports a significant incident needs: early warning within 24 hours, notification within 72 hours and a final report within one month. An unknown answer counts as not done; a missing owner or restore test, or a report past its deadline, turns the NIS2 light red." },
];

export const glossaryById = (id: string) => GLOSSARY.find((g) => g.id === id);

export const FIRST_RUN_SLIDES: { title: string; body: string }[] = [
  { title: "You are in the demo", body: "This is the Halvard Group, a made-up manufacturer, already filled in so you can look around. No questionnaire first." },
  { title: "What this app is for", body: VALUE_LINE },
  { title: "Find your way", body: "Each page has one or two lines on what it is for. Learn more is optional. Dotted words show a definition on hover." },
  { title: "Using AI with company data", body: "AI data rules lists each source people might feed into an AI tool, with a checked decision, an owner and a short EU AI Act primer." },
  { title: "Your own company, later", body: "Assess your own company is optional and takes three short situations. “Start an empty model” gives you a blank one. You can switch from Start here." },
];
