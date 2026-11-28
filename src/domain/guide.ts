/**
 * Plain-language help for first-time users: the three-step journey, a short intro per page,
 * and a glossary. Static text only; nothing here calls a service.
 */

export type JourneyPhase = "diagnose" | "design" | "plan";

export const PHASES: { id: JourneyPhase; n: number; title: string; verb: string; produces: string; blurb: string }[] = [
  {
    id: "diagnose", n: 1, title: "Diagnose", verb: "See where you stand",
    produces: "A maturity picture and a short list of where to start",
    blurb: "Answer short workplace situations. Pick what really happens today. No right answers.",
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
  /** What this page is for. */
  purpose: string;
  /** What to do here. */
  todo: string;
  /** What you get out of it. */
  get: string;
}

/** Terms written as [[id]] or [[id|label]] become hover definitions. */
export const PAGE_GUIDE: Record<string, PageGuide> = {
  "/assess": {
    phase: "diagnose",
    purpose: "Find out how data governance really works in your company today.",
    todo: "Open each situation and pick the answer closest to what actually happens. Quick is 10 situations, Full is 18.",
    get: "A [[maturity]] score per mission, and a short list of where to start.",
  },
  "/missions": {
    phase: "design",
    purpose: "Six outcomes a good governance setup must deliver, with how far you have got on each.",
    todo: "Open a mission, tick off its practices and mark which outputs exist. Weak ones are red.",
    get: "A progress view per mission and a checklist of what is still missing. Coverage mixes your diagnostic answers (50%), approved outputs (30%) and practice progress (20%).",
  },
  "/design": {
    phase: "design",
    purpose: "Decide who is in charge of what: bodies, roles and who may decide.",
    todo: "Pick how your office is organised, then fill the roles, the [[raci]] table and the [[decision-rights]]. Vacant roles show in red.",
    get: "A clear structure with an owner for every process and decision.",
  },
  "/configure": {
    phase: "design",
    purpose: "Turn the structure into daily routines you can run and measure.",
    todo: "Check the workflows and their deadlines, then the [[dq-rule]]s, the [[control]]s and the [[kpi]]s.",
    get: "Procedures with owners and deadlines, plus the numbers you will report on.",
  },
  "/catalog": {
    phase: "design",
    purpose: "Agree what your key data means and where it comes from.",
    todo: "Add business terms to the glossary, then check the [[lineage]] of each [[cde]] from source to report.",
    get: "One shared meaning for each key term and a map of how figures travel.",
  },
  "/dq-issues": {
    phase: "design",
    purpose: "A single list of data problems, so each one has an owner and a deadline.",
    todo: "Log an issue, then move it along: triage, assign, fix, check, close.",
    get: "Open problems you can chase, with age and severity.",
  },
  "/protect": {
    phase: "design",
    purpose: "Make sure sensitive data and new uses of data, including AI, are checked before they go live.",
    todo: "Record each review that is needed and screen datasets planned for AI.",
    get: "A register of reviews and a list of data that is safe to use.",
  },
  "/ai-rules": {
    phase: "design",
    purpose: "Decide which company data AI tools may use, and under what conditions.",
    todo: "List each [[ai-data-rule]]: the source, its owner, how sensitive it is and what AI may do with it. Fix the gaps listed below the matrix.",
    get: "One clear rule per source, and a list of what still needs an owner, a decision or a review.",
  },
  "/change": {
    phase: "design",
    purpose: "A model only works if people use it. Plan how you will bring them along.",
    todo: "Add the messages you will send, and score each adoption checkpoint from 1 to 5.",
    get: "A communication plan and a view of where adoption is stuck.",
  },
  "/roadmap": {
    phase: "plan",
    purpose: "A plan built from the gaps found so far: what to do first, next and later.",
    todo: "Read the phases, then open the Policy library for ready-to-edit policy drafts.",
    get: "A phased roadmap and policy drafts that update as the model changes.",
  },
  "/simulate": {
    phase: "plan",
    purpose: "Test the model against five pressure situations, such as an ownership dispute, a data problem just before a deadline, or a key steward leaving.",
    todo: "Pick a scenario and step through it. At each branch, choose how your team would react.",
    get: "A score and the exact bottlenecks and gaps in who is accountable.",
  },
  "/validate": {
    phase: "plan",
    purpose: "An automatic review that finds weak spots in your model.",
    todo: "Start with the red Critical items. Use Apply fix where it is offered, or Fix to jump to the page.",
    get: "A health score and a ranked list of what to improve.",
  },
  "/implement": {
    phase: "plan",
    purpose: "Your finished operating model as one document you can share.",
    todo: "Read through it, then print it or save it as a PDF.",
    get: "A ready-to-circulate blueprint generated from your current model.",
  },
  "/export": {
    phase: "plan",
    purpose: "Move your model in or out as a file, or map it to a data tool.",
    todo: "Download the JSON file, or import one you saved earlier.",
    get: "A backup file and a map to common data catalogue tools.",
  },
  "/glossary": {
    phase: "help",
    purpose: "Plain-English meanings for the terms used in this app.",
    todo: "Search or browse. Hover over dotted words anywhere in the app for a quick definition.",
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
  { id: "tolerance", term: "Tolerance", short: "How much error is acceptable before action is needed.", more: "Example: up to 1% of records can have a missing postcode." },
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
  { id: "vacant", term: "Vacant role", short: "A role with nobody assigned yet.", more: "Vacant accountable roles are flagged because nobody can be held to account." },
];

export const glossaryById = (id: string) => GLOSSARY.find((g) => g.id === id);

export const FIRST_RUN_SLIDES: { title: string; body: string }[] = [
  { title: "Welcome to Governance OS", body: VALUE_LINE },
  { title: "Three steps", body: "1. Diagnose: see where you stand. 2. Design: decide who does what. 3. Plan: stress-test it and export a 90-day plan. The left menu follows the same order." },
  { title: "You are never lost", body: "Every page opens with a short box saying what it is for and what to do. Dotted words show a definition on hover. The Glossary lists them all." },
  { title: "Using AI with company data", body: "AI data rules records, source by source, what AI tools may use: who owns it, how sensitive it is and whether prompts are logged. Gaps are listed with a fix button." },
  { title: "Demo or your own", body: "The Halvard Group demo is a made-up manufacturer, pre-filled so you can explore. Start my own gives you an empty model for your company. You can switch any time from Start here." },
];
