# Governance Studio

> Public snapshot for review. This repository has no prior commit history. The product does not call an AI model at runtime. See [HANDOVER.md](./HANDOVER.md) for the stack, how to run it, design constraints, and how to send feedback (a list of concrete changes or patches). A private repository remains the source of truth.

Build "Governance OS — Governance Operating Model Designer & Simulator", a working, navigable web prototype for Data Governance professionals. A Head of Data Governance in any industry must be able to open it and actually USE every screen. Signed-out visitors see a public landing page and can run the free diagnostic. The Halvard demo opens at `/overview`.

## Current build

Local-first demo still works with no account (Halvard Group seed in `localStorage`). Signed-in users can save a workspace to the hosted project, switch workspaces, or start a blank model. A public landing page at `/` offers a ten-situation diagnostic without sign-up.

### Accounts and plans
- Magic-link sign-in (Google is ready in the app once the provider is enabled).
- Env: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public values; a committed public config is the fallback). Never put a service-role key in the client.
- Free: quick diagnostic and overview. Pro: full diagnostic, operating-model design, stress-test, roadmap, blueprint export. Checkout uses `VITE_STRIPE_PAYMENT_LINK` when set; otherwise the product shows a waitlist. The price is a placeholder until it is decided.


## Hard constraints
- The signed-out demo is still local-first: a typed zustand store persisted to localStorage (key "govos-state-v1") with a complete Halvard Group seed. The top bar has a "Reset demo" button when you are in the demo. Signed-in workspaces are saved to the hosted project; the domain model stays storage-agnostic.
- Architecture: put the domain model in typed modules: src/domain/types.ts (all interfaces), src/domain/seed.ts (demo data for the fictional "Halvard Group"), src/domain/engine/ (pure functions: maturity scoring, RACI validation, simulation engine, validation/weakness detection, blueprint generation). UI components only call these. Add a short comment in types.ts that the model is storage-agnostic so it can later move to cloud or self-hosted.
- UI language: English. Enterprise-premium aesthetic: dark navy sidebar (#0B1730-ish), light neutral content area, slate grays, one accent (teal/cyan) plus semantic colors (green/amber/red). Dense but readable, Inter font, shadcn/ui components, recharts for charts, lucide icons. No stock photos, no hero sections, no emojis.
- Fictional data only. Header shows "Halvard Group · Enterprise Data Office" as the active workspace.

## Layout
Left sidebar (collapsible) with: Overview, then a numbered flow section: 1 Assess, 2 Design, 3 Configure, 4 Simulate, 5 Validate, 6 Implement; then "Data Quality Issues"; footer item "Export model". Each flow item shows a small completion/health badge. Top bar: page title, breadcrumb, "Reset demo", "Export JSON". Use react-router routes for each page.

## Domain model (types.ts)
- GovernanceBody {id, name, type: 'council'|'cdo_office'|'domain_owner'|'steward'|'custodian'|'dq_team'|'other', description, parentId?, members: number, cadence?}
- Role {id, name, bodyId, holder (person name or null = VACANT), domain?: 'Finance'|'Sales'|'Supply Chain'|'Customer'|'Operations'|'IT', capacity: 0-100 (% availability), backupRoleId?}
- Process {id, name, description}. Seed processes: Glossary term approval, DQ issue resolution, CDE certification, Lineage attestation, Policy exception, New source onboarding.
- RaciMatrix: Record<processId, Record<roleId, 'R'|'A'|'C'|'I'|null>>
- DecisionRight {id, decision, ownerRoleId, escalationRoleId, threshold}
- Workflow {id, processId, name, steps: WorkflowStep[]}; WorkflowStep {id, name, roleId, slaHours, escalationRoleId?, escalateAfterHours?}
- Control {id, name, type: 'preventive'|'detective', frequency, ownerRoleId, linkedProcessId}
- Kpi {id, name, formula description, target, current, unit, direction: 'higher'|'lower'}
- DataElement (CDE) {id, name, domain, ownerRoleId|null, stewardRoleId|null, regulatoryReports: string[] (reports and obligations the CDE feeds), lineageCoverage %, certified boolean}
- AssessmentQuestion {id, domain, text, levels: string[5]}; answers Record<id, 1-5>
- Scenario, SimulationRun, Weakness, DQIssue (see below).

## Seed data (Halvard Group, a fictional manufacturing and distribution company) — make it realistic
Bodies: Data Governance Council (chaired by CDO, monthly), CDO Office / Enterprise Data Office, Domain Data Owners (Finance, Sales, Supply Chain, Customer), Data Stewards, Data Custodians (IT / Data Platform), DQ Centre of Excellence.
Roles (~14) with names e.g. "Chief Data Officer – Elena Marsh", "Head of Data Governance – David Okafor", "Finance Data Owner – Priya Raman", "Sales Data Owner – Marco Bellini", "Supply Chain Data Owner – VACANT" (intentionally vacant), "Finance Data Steward – Tom Hale" (capacity 40%), "Sales Data Steward – Aisha Khan", "Supply Chain Data Steward – Lena Vogel" (no backup), "Data Platform Custodian – Raj Patel", "DQ Lead – Sofia Mendes", "Compliance Reporting Lead – James Carter", "AI Governance Liaison", "Data Architect", "COO Delegate".
RACI: mostly sound, but seed 3 deliberate flaws: CDE certification has TWO 'A's (Finance and Sales owners); Policy exception has NO 'A'; Lineage attestation has no 'R' assigned to a filled role (R is the vacant Supply Chain owner).
Workflows for each process with 3-5 steps, SLAs in hours, escalation. Seed one step with no escalation path (dead end) and one SLA longer than the compliance window.
~25 CDEs (e.g. "Net Revenue", "Customer Account Number", "Gross Margin", "Inventory on Hand", "Supplier Lead Time", "Customer Segment", "Unit Price", "Demand Forecast", "GL Account Balance", "Legal Entity"...) mapped to reports (annual financial statements, statutory accounts, management dashboard, board KPI pack, inventory report, supplier scorecard). 3 unowned, some uncertified, lineage coverage varied.
KPIs (~8): % CDEs with named owner, % CDEs certified, DQ issues closed within SLA, Lineage coverage of critical CDEs, Avg issue resolution time (days), Glossary terms approved, Open critical DQ issues, Steward capacity utilisation.
Controls (~8).
DQ issues (~12) at various stages.

## 1. Assess
Scenario diagnostic with 18 situations (or a 10-situation quick path) across six missions. Each situation has five behavioural answers (Ad hoc through Leading), optional notes and confidence. The page shows the current practice score, a radar of missions versus target, a where-to-start heatmap, quick wins and a generated 90-day plan. Changing answers updates the plan live.

## 2. Design (Governance Designer)
Tabs:
- Operating Model: visual governance diagram (hierarchical org chart drawn with React Flow / @xyflow/react, or clean SVG/CSS tree) of bodies and roles; vacant roles shown with red dashed border; click node to edit in side sheet (name, holder, capacity, backup, body). Buttons: add body, add role, delete.
- Roles: editable table of roles.
- RACI Matrix: grid processes (rows) × roles (columns), each cell a click-to-cycle selector (–, R, A, C, I) with color coding. Live validation per row: badge "OK" / "Multiple A" / "No A" / "No R" / "R is vacant". Process selector + "add process".
- Decision Rights: editable table (decision, owner, escalation, threshold).

## 3. Configure
Tabs:
- Workflows: per process, a horizontal step pipeline (cards with role, SLA hours, escalate-to, escalate-after). Edit steps inline, add/remove/reorder steps. Show total end-to-end SLA and warnings (no escalation, SLA exceeds the compliance window of e.g. 120h for compliance-critical processes, step owner vacant).
- Controls: editable table.
- KPIs: editable cards with target vs current, RAG status, small sparkline (fake history).

## 4. Simulate (Simulation Lab) — THE CORE OF THE PRODUCT
Scenario library with 5 scenarios (cards with description, compliance or audit relevance, difficulty, last result):
(a) "Ownership conflict on a shared CDE" — Finance and Sales both claim ownership of "Net Revenue"; definitions diverge.
(b) "Critical DQ break 3 days before a statutory filing" — unit prices null on 4% of order lines.
(c) "Unowned CDE discovered during the annual data attestation" — "Inventory on Hand" has no owner while the COO must sign the attestation.
(d) "Steward departure causes SLA breaches" — Supply Chain Data Steward resigns; queue builds.
(e) "New source system onboarded without lineage" — a new e-commerce platform feeds the gross margin calculation.

The simulation engine (pure function in src/domain/engine/simulation.ts) runs the scenario step-by-step AGAINST THE CURRENT MODEL: it looks up the relevant process's RACI (who is R and A), the workflow steps and SLAs, escalation paths, role vacancy, role capacity and backups, CDE ownership. Rules (implement concretely):
- If process has exactly one A and a filled R → step proceeds at SLA; if multiple A → add "decision conflict" delay (+48h) and lower accountability clarity; if no A → escalate to Council (+72h, waits for next council cadence) and accountability clarity drops sharply.
- Vacant role in a step → if backupRoleId exists, backup acts (+24h); otherwise step stalls until escalation; if no escalation path → dead end, outcome "Unresolved".
- Capacity < 50% multiplies step duration by 1.5.
- Escalation fires when step duration > escalateAfterHours.
- Compliance or audit deadline in scenario (e.g. 72h for b, 120h for c) compared to total time → compliance risk.
Run UI: a "Run simulation" button, then a step-through player (Next step / Auto-play / Restart). Show a vertical event timeline with timestamps (T+0h, T+12h ...), actor (role + person), action, and colored markers for delays/bottlenecks/escalations. At 2 branching points per scenario the user must choose a decision (e.g. "Escalate to Council now" vs "Let domain owners negotiate" vs "Apply interim definition and log policy exception"); each choice changes subsequent time/risk. Final outcome panel: Time to resolution (hours vs deadline), Compliance risk (Low/Medium/High/Critical), Accountability clarity (0-100), Bottlenecks found (list), overall score (0-100), plus "Weaknesses detected" that link to the Design/Configure page to fix. Save every run to history (table with scenario, date, score, model version). Include a "Compare with previous run" view so the user can fix the model (e.g. assign a single A, fill the vacant Supply Chain owner, add a backup) and rerun to see the score improve. Results MUST actually change when the model changes. Also "Run all scenarios" to get a stress-test summary.

## 5. Validate
Aggregates: static model checks (from engine) + simulation results. Show a model health score, counts by severity, and a list of weaknesses: missing CDE owners, RACI rows with multiple A or no A or no R, vacant roles without backup, workflow steps without escalation (dead ends), SLAs exceeding compliance windows, overloaded stewards, KPIs off target, and failed scenarios. Each weakness card: severity, evidence, governance impact (what goes wrong if the weakness stays open), recommended fix, and a "Fix in Design/Configure" button that navigates to the right tab. Optional "Apply suggested fix" one-click for simple ones (e.g. set a single A, assign backup). Bar chart of weaknesses by category.

## 6. Implement (Implementation Blueprint)
"Generate blueprint" builds a structured document from the current model: 1 Executive summary (maturity, health score, key risks), 2 Operating model summary (bodies, roles, vacancies), 3 RACI tables per process, 4 Decision rights, 5 Procedures (generated step-by-step procedure per workflow with SLAs and escalation), 6 Controls & KPI set with targets, 7 30/60/90-day roadmap (derived from gaps and weaknesses: critical fixes in 30 days, etc.) as a timeline, 8 Open risks. Rendered as a clean document view in-app with a table of contents. Exports: "Print / Save as PDF" (window.print with print CSS), "Download Markdown", "Download JSON". Separate "Export model" page/dialog: downloads full model JSON (schema version, bodies, roles, raci, workflows, CDEs, KPIs) with a note "Interchange format designed for future mapping to Collibra, OpenMetadata, Microsoft Purview / Fabric" and a mapping table (Governance OS entity → Collibra asset type / OpenMetadata entity / Purview concept). Also "Import model JSON".

## Data Quality Issues (demo workflow)
Issue log table (id, title, CDE, report impacted, severity, stage, owner, opened, SLA due, SLA status On track/At risk/Breached). Stages: Logged → Triage → Assigned to owner → Remediation → Validation → Closed, shown as a kanban board (drag or "Advance" button) and a detail sheet with history timeline, root cause, remediation plan. Owner auto-suggested from CDE owner in the model (shows "No owner – escalate" if unowned). "Log new issue" form. KPIs at top (open, breached, avg age).

## Overview dashboard
Cards: Maturity score, Model health score, % CDEs owned, Last simulation score, Open DQ issues / breached. Radar mini-chart, top 5 weaknesses, recent simulation runs, flow progress (Assess→Implement) with "next recommended action". Everything computed from the store.

Make sure the app builds without TypeScript errors and every route renders with the seed data. Prioritise working logic over decoration.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d55349cf-5d37-4716-9cdd-db5c373336de).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Missions and diagnostic (govos/3.0)

- Six outcome missions: Decide & be accountable, Trust the data, Know your data, Protect & use responsibly, Run the data estate, Make it stick. Each rolls up practices, outputs, methods, measures, accountabilities and policy. Coverage = 50% practice score + 30% approved outputs + 20% practice progress.
- Diagnostic (/assess): 18 situation-based questions (or a 10-situation quick path). Answers are behavioural descriptions, not a 1–5 exam grid. Optional notes and confidence. Results: a where-to-start heatmap, quick wins, and a generated 90-day plan that also appears on the roadmap.
- Practice levels: Ad hoc, Emerging, Working, Embedded, Leading.
- Pages are organised around jobs to be done (Diagnose, Missions, Operating model, Catalogue, Quality, Responsible use, Adoption, Roadmap, Stress-test, Review, Blueprint). Older /knowledge-areas bookmarks redirect to /missions.
- Saved models on earlier schema versions are upgraded in place; matching answers are mapped onto the new situations and user edits are kept.


## Practice coverage (activities, ethics, change, organisation)
- Six missions, including ethics reviews, analytical platforms and adoption, each with a practice checklist, methods, outputs and trackable measures (live where the model already holds the data).
- Diagnostic: 18 situations (10 in quick mode). Scores sit on a named 1–5 scale (Ad hoc, Emerging, Working, Embedded, Leading).
- Design includes an organisation-model selector (Centralised, Replicated, Federated, Hybrid) with implications for decision-making.
- Change & ethics page: communication plan, adoption checkpoints (awareness, desire, knowledge, ability, reinforcement) and an ethics review register for significant data uses.
- New roles: Records Manager, Data Scientist. Schema govos/3.0: models saved as 2.0, 2.1 or 2.2 are upgraded in place, answers are mapped onto the new situations, and edits are kept.
