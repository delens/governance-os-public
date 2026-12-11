# Handover for reviewers

This is a **public, read-only snapshot** of Governance Studio. A private repository remains the source of truth. Please do not treat this copy as the place to merge work. Return feedback as a list of concrete changes or patches (file path, what to change, and why).

The app does **not** call an AI model at runtime. Scores, diagnostics, stress-tests, roadmaps and blueprints are deterministic rules and calculations in the client. AI is not required to run or use the product.

## What this product is

**Governance OS — Governance Operating Model Designer & Simulator.** It helps a Head of Data Governance (or similar lead) design, test and explain an operating model their organisation can actually run.

A first-time visitor lands straight in the pre-filled Halvard Group demo (Start here / overview), not on a questionnaire. An optional “Assess your own company” path asks three short workplace situations (`/try`); the full eighteen-question diagnostic stays on Diagnose (`/assess`). After sign-in, people can save workspaces, design the model, stress-test it, build a roadmap and export a blueprint.

The demo organisation is the fictional **Halvard Group**, a manufacturing and distribution company (Enterprise Data Office). Keep it that way.

## Stack

- Language and UI: TypeScript, React 19, Vite 8
- Routing: TanStack Router / TanStack Start
- State: Zustand, with `localStorage` persistence for the local demo (`govos-state-v1`)
- Styling: Tailwind CSS 4, shadcn/ui, lucide icons, recharts
- Hosted accounts (optional): Supabase (magic-link auth, workspaces, row-level security). The committed anon / publishable key is meant to be public; data protection is in the database policies.
- Plans: `PRO_ENABLED` in `src/lib/cloud/plans.ts` is currently `false`, so every feature is unlocked for anonymous and signed-in users, and Pro/pricing/upgrade UI is hidden. The old plan limits and Stripe/waitlist code remain in the repo, dormant, so Pro can be switched back on later. Do not treat the waitlist or payment link as a live offer while the flag is off.
- Tests: Vitest + Testing Library

## How to run

```bash
bun install        # reference package manager (bun.lock is committed)
bun run dev
```

npm also works on Node 24 (`npm install`, `npm run dev`). Then open the URL Vite prints. The site root `/` redirects into the Halvard demo at `/overview`. The optional three-question company check is `/try`.

Other useful scripts:

```bash
npm test              # Vitest, once
npm run lint          # eslint (must pass)
npx tsc --noEmit      # type check
npm run build         # default production build
npm run build:static  # static SPA build (GOVOS_STATIC=1), used for a free static host
```

Optional env (see `.env.example`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_STRIPE_PAYMENT_LINK`. If they are unset, the committed public config is the fallback. Never put a service-role key in a `VITE_` variable or a committed file. `.env` files are gitignored.

## Folder map

| Path | Role |
| --- | --- |
| `src/domain/types.ts` | Typed domain model (storage-agnostic) |
| `src/domain/seed.ts` and `seed-*.ts` | Halvard demo data |
| `src/domain/diagnostic.ts`, `missions.ts`, `knowledge.ts`, `practice.ts`, `scenarios.ts` | Diagnostic questions, outcome missions, catalogues, stress-test scenarios |
| `src/domain/guides/`, `item-guides.ts`, `seed-delivery.ts` | Plain guides for every mission item, and the Halvard demo evidence |
| `src/domain/engine/` | Pure functions: scoring, validation, simulation, coverage, blueprint, 90-day plan, AI data rules (`ai-rules.ts`), delivery checks (`delivery.ts`) |
| `src/store/model.ts` | Zustand store used by the UI |
| `src/routes/` | Pages (demo overview, optional diagnostic, design, configure, simulate, validate, export, AI data rules, …) |
| `src/components/gov/` | App shell, public shell, diagnostic report, paywall, workspace switcher |
| `src/lib/cloud/` | Supabase client, session, persistence, plans, waitlist |
| `src/test/` | Unit and routing tests |
| `supabase/` | Migrations and an optional webhook function (reads secrets from runtime env only) |
| `render.yaml` | Static-site build settings |

## Data model

Saved models use schema **`govos/3.0`**. On load, older schemas are upgraded and user edits are kept (`upgradeModel` in `src/domain/seed.ts`). The model includes bodies, roles, processes, RACI, policies, glossary terms, critical data elements, lineage, systems, data-quality rules and issues, controls, assessment answers, scenarios, missions, practice coverage, and related catalogues. The types file states that the model has no dependency on browser storage, so it can move to a hosted or self-hosted backend.

## Key domain files

- `src/domain/types.ts` — interfaces
- `src/domain/frameworks.ts` — short, static references to GDPR, the EU AI Act, ISO/IEC 25012, ISO 8000, ISO/IEC 42001, ISO/IEC 38505 and NIS2 (official links only; not legal advice)
- `src/domain/engine/structured.ts` — normalisers and date checks for structured fields
- `src/components/gov/AiActPrimer.tsx` — “What is an AI source?” plus a collapsed EU AI Act primer
- `src/domain/seed.ts` — demo seed and schema upgrades
- `src/domain/diagnostic.ts` and `src/domain/engine/diagnostic.ts` — situation-based diagnostic and scoring
- `src/domain/engine/validation.ts` — weakness detection and auto-fixes
- `src/domain/engine/simulation.ts` — stress-test runs
- `src/domain/engine/blueprint.ts` — blueprint document
- `src/domain/engine/knowledge.ts` and `practice.ts` — coverage and practice logic (use effective statuses from `delivery.ts`)
- `src/domain/engine/delivery.ts` — evidence checks and the review step (awaiting review, approve, send back)
- `src/domain/engine/report.ts` — steering committee report data (rendered by `src/routes/report.tsx`)
- `src/domain/engine/model-file.ts` — Save to file / Open from file validation and migration
- `src/test/governance.test.ts` — wording and level-name guards, among other checks

## Tests

`npm test` runs Vitest on `src/**/*.{test,spec}.{ts,tsx}`:

- `app-routing.test.tsx`
- `engine.test.ts`
- `governance.test.ts`
- `journey.test.ts`
- `knowledge.test.ts`
- `onboarding.test.ts` (diagnostic result → workspace, company names)
- `plans.test.ts`
- `practice.test.ts`
- `review-fixes.test.ts` (blueprint numbering, blank-model stress-test, deep links)
- `roles-dq.test.ts` (role references on delete, quality-issue close guard)
- `round2.test.ts` (own-model upgrade, body/process/system/hop guards, run comparison baseline, default roles, mission links)
- `ai-rules.test.ts` (AI data rules: gaps and one-click fixes, coverage, migration of saved models, references, plan gating)
- `round3.test.ts` (explicit mission links, owner suggestions, saved diagnostic fallback)
- `src/lib/cloud/providers.test.ts`
- `src/lib/cloud/persist-errors.test.ts` (plain-language cloud-save errors)
- `first-visit.test.tsx` (results-page on-ramp without an account, preserved pending answers, in-place mission assignment)
- `landing.test.tsx` (demo-first landing, three-question quick set, page-guide references, AI-rule validation)
- `owners.test.ts` (starter role pack, migration offer, add/assign/mark vacant)
- `owner-picker.test.tsx` (grouped owner dropdown and add-a-role)
- `weakpoints.test.ts` (evidence review, review migration, model files, steering committee report, About wiring)
- `review-round2.test.ts` (folded Start here, Review groups, Blueprint sections, roadmap and report caps, phone header)
- `review-round3.test.ts` (phone report cards, grouped diagnostic, NIS2 and AI Act wording, demo data consistency, stress-test outcome labels, own-model wording)
- `review-round4.test.ts` (quick-diagnostic maturity over answered missions, Next situation, value line and meta, contrast tokens, skip link, labelled selects, stress-test wording)
- `round1.test.ts` (AI Act dates, page titles, sign-in wording, phone layout guards, accessible labels)
- `src/lib/cloud/email-otp.test.ts` (6-digit email code: normalising, completeness, trying the code types in order)
- `e2e-findings.test.ts` (end-to-end walk findings: fresh own model, Start here text, report review claims)
- `overnight-r1-dq.test.ts` (data quality levels, business vs technical rules, roll-up, migration, outputs, completed example)
- `overnight-r1-review.test.ts` (rule delete cleans issue references, rule ids, quick diagnostic copy, escalation duration)

305 tests in total at this snapshot (includes `auth-callback.test.ts` and `providers.test.ts` for the magic-link sign-in fix).

Please keep them green if you propose code changes.

## Changes since last review

### Start here scorecard (11 December 2026)
- **Health ring.** The Model health tile on Start here now shows a ring beside the number. The ring is decorative; the number, the sub text, the trend and the "Policy exceptions" pair are unchanged, so the score is computed exactly as before.
- **NIS2 readiness strip.** A new strip between the numbers and "Needs attention" shows the NIS2 light (Red, Amber or Green, as text and colour), one summary line, three counters (systems with something to complete, suppliers to review, incidents past a reporting deadline), two links (NIS2 systems, incident register) and a "What is behind this" toggle with a chevron that holds the full reasons. It only reads the existing NIS2 overview in `src/domain/engine/nis2.ts`, says it is "not part of" the health score, and shows nothing at all on an empty model or on a fresh own-company start.
- **Check.** Halvard stays 39/49/7 with the NIS2 light red; Nordvik shows a green strip; an empty model shows none. New file `src/components/gov/Nis2Strip.tsx`; `Stat` in `src/components/gov/ui.tsx` gained an optional `media` slot.

### 7 December, CET: NIS2 made fuller, four rounds (1,049 tests; was 1,014)
Only NIS2, in plain words, with no AI at runtime, no backend and no new data service. Nothing about other regulations was added. Halvard health stays 39 / 49 / 7: the new NIS2 measures, incidents and suppliers are kept out of health, as exceptions are.
- **Article 21 measures per system in scope (N1).** A short checklist in each system's details: access control and MFA, backup and restore (worked out from the existing restore test), vulnerability handling, encryption, incident handling and supplier security. Each is yes / no / not known. No or not known on a critical measure turns the NIS2 light amber; a missing owner or restore test stays red. The Systems tab flags "N NIS2 measures to confirm".
- **Incident register (N2).** A new tab under Registers, "NIS2 incidents": date and time detected, systems affected, significant yes/no, and the dates of the early warning (24 hours), the notification (72 hours) and the final report (one month). The page shows each deadline and whether it was met; a date-only detection counts to the end of that day. A significant incident past a deadline turns the NIS2 light red and adds one Review finding. CSV and Excel export and import work like the other registers; deleting a system removes it from incidents; the change log and search cover it.
- **Critical suppliers (N3).** Each system can list its suppliers with a "security reviewed on" date. An in-scope system with a supplier never reviewed, or reviewed more than 12 months ago, is a gap (amber). Suppliers have their own column in the systems export and import.
- **Visible everywhere (N4).** The pack's NIS2 row now lists measure, supplier and incident gaps, with a line "NIS2 in numbers"; the report's section 6 has the same block; the blueprint adds the tables "NIS2 incidents" and "NIS2 systems in scope and their suppliers"; the Registers tab counts include incidents. All of them read the same shared counter functions in `src/domain/engine/nis2.ts` and `register-gaps.ts`.
- **Demo data.** Halvard: one significant incident notified on time and one minor; a mixed picture of measures (ERP complete; warehouse and plant systems with gaps; one supplier never reviewed). The NIS2 light stays red, now with more reasons. Nordvik: all five in-scope systems fully confirmed, one minor incident, light green. An empty model shows "nothing to check yet", no numbers.
- **Details panel.** On desktop the system details row stays at the left edge of the sideways-scrolling table instead of being clipped.

### 7 December, CET: polish pass, seven presentation-only rounds (1,014 tests, unchanged)
Look and feel only: no number, text or rule changed. Halvard health stays 39 / 49 / 7, every page text is identical to before (checked on 44 routes), and the printed committee pack is pixel-identical (5 pages).
- **One keyboard focus ring.** Links, buttons, tabs, selects, inputs, text areas, checkboxes, radios, switches and close buttons show the same 2 px ring with a 2 px gap, on keyboard focus only; a mouse click shows nothing.
- **Registers tab bar.** Each of the three groups is its own row, with a fixed-width group label on the left, a clearer active tab and red count chips centred on their tab. The phone already used a picker, so nothing changed there.
- **Record cards** (master data, code lists, contracts, exceptions and other read-first cards): one muted label style, one medium-weight value style, more room between rows, the Edit button and the menu grouped at the top right.
- **Committee pack, on screen only.** A white sheet with a soft shadow on a light grey surround, up to about 60 rem wide, and larger section headings. Print is untouched.
- **Missions.** The cost-by-owner rows and the mission cards share one padding, one title size and one progress bar height, with more space under the summary figures.
- **Page headers and empty states.** One spacing from title to intro to first card; action buttons no longer squeeze the title (the Print button on the pack no longer wraps); the empty-state icon sits in a soft circle.
- **Phone table cards.** More padding, 12 px muted labels (were 10 px capitals) and a thin divider between label and value rows.

### 7 December, CET: review D, six rounds (1,014 tests)
- **NIS2 light is stricter.** An in-scope system is red if it has no owner, no tested recovery, or a restore test older than 12 months (new optional "Last restore test" date on a system, also in the spreadsheet import and export). Not assessed stays amber. RTO/RPO and escalation contact are not fields in the model, so they are not checked. Halvard now shows red (the production execution system was last tested 14 months ago, 6 systems not assessed); Nordvik stays green through its own dated tests. Halvard health stays 39 / 49 / 7.
- **Policy exceptions sit beside the health score, not in it.** "Policy exceptions: N active, M expired" (expired in red) on the overview, committee pack page 1 and the report. Halvard: 1 active, 1 expired. Nothing in the code ever let an expired exception hide the gap underneath, so there was nothing to remove.
- **AI rules say what Confidential means.** The help text now says it covers company IP and commercial data (drawings, bills of materials, formulas, supplier prices, margins, contracts), not only personal data. Halvard's drawings and bills of materials rule and supplier contracts rule read as trade secrets, with written conditions.
- **Empty model menu.** Review, Committee pack, Report and AI data rules stay reachable; on an own model with no system or no named owner they are grouped as "Outputs" with a small "Ready after setup" hint. The demo and the finished example keep the full menu.
- **Manufacturing starter.** One click adds placeholder ERP, MES, PLM and WMS systems and master data for Material, Supplier, Customer, Bill of materials and Order. Everything is editable, owners stay empty, running it twice adds nothing.
- **Local-only data is visible.** The header says "Saved in this browser · last export: never / X ago" with a one-click Export. Reset demo and switching model now say how many changes no file holds, with "Save a copy first".
- **One rule for late dates.** A review, certification or expiry date is late only after its day has passed, the same in documents, glossary terms, code lists, report certifications, exceptions and issue deadlines. Dates without a time are shown as written in every time zone (tested in three). The 90-day plan module is renamed so two files no longer share the name diagnostic.ts. Overview, pack and report already shared one open-issue count; a test now pins it.
- Not done on purpose: import preview (it already shows added, updated and unchanged before applying), RACI and validate labels (they already name their denominators). Still open as the buyer blocker: several people working in one shared model, and an audit trail that cannot be edited. Both need a backend.

### 6 December evening, CET: review C round C12, Nordvik is green by its data (970 tests)
The finished example keeps its original targets (critical data certified ≥ 90%, approved glossary terms ≥ 12). It reaches them by certifying all 9 critical data elements (100%) and approving all 12 glossary terms (including Backorder and Return). The supplier contract library is assessed as possibly in NIS2 scope, with recovery already tested — not marked out of scope as a shortcut. Halvard stays 39 / 49 / 7.

### 6 December evening, CET: review C rounds C1 to C11, one set of numbers, safer AI rules, exports that round-trip, a lighter start (969 tests)
1. **Build** (C1): the Catalog switch type error (TS2375) is fixed. Strict tsc now also runs against the dependency tree pinned in bun.lock, which is where it showed up.
2. **One set of numbers** (C2, C3):
   - Registers, the report (section 6) and the blueprint (section 16) all count gaps with the same checks. Policy exceptions are listed there too (expired, awaiting a decision, self-approved, over a year). Draft contracts on critical flows count as gaps. Art. 30 records now flag missing recipients and a DPIA marked needed. Exceptions stay out of model health.
   - On an empty model the blueprint says "not assessed / not scored", mission coverage is 0 or "—" until an answer, and Review shows health out of 100.
3. **AI data rules** (C4): confidential data allowed in any tool is a high gap, with a one-click fix to "Internal AI tools only". Confidential internal use needs conditions. A rule with no decision no longer also asks for a review. Halvard moves to 39 / 49 / 7 (one duplicate finding gone).
4. **Pack** (C5, C8): NIS2 is red when a system may be in scope and recovery is untested. The retention row always shows. Expired high-risk exceptions and failing controls come first among the decisions. Page one no longer forces a page break, and a loaded comparison file appears once. Nordvik, the finished example, is green throughout. Halvard has NIS2 assessed for 9 of 15 systems.
5. **Exports and imports** (C6): the processing export keeps Role and the controllers served (Art. 30(2)), and data contracts can be updated from a sheet.
6. **Robustness and accessibility** (C7, C8): the green colour pair is 5.9:1. All browser storage goes through one safe helper, with a toast and "Save to file" when the browser refuses to save. Policy exceptions are in the change log. The recall list prints in place without a pop-up. Editor fields are labelled groups.
7. **First minutes** (C9): the demo's Start here leads with the biggest gap ("Switch model" holds the three ways in). A new model gets two first steps (systems or CSV, then roles). Review, Committee pack and Report are always in the menu.
8. **Daily use** (C10, C11): the quality scorecard splits the pass rate between data in board, regulator and external reports and day-to-day data. Pack and report figures match the Stat cards. Badges use the semantic variants. The quality-rule and measure tables have an Edit button per row that opens the same drawer as the cards, and their cells read as text until hover or focus. A systems sheet in a new model creates the named owners by default. The blueprint has a jump list on narrow screens.

### 6 December, CET: Lovable visual and UX polish pack (#162, 914 tests)
A presentation-only polish of the shared visual system (cards, tables, buttons, tabs, stat tiles, empty states and hover) on Start here, the diagnostic, Missions, Catalogue, Quality and related shared components. Content, numbers and routes are unchanged (Halvard health stays 38 / 50 / 7). The config-package version bump Lovable included was left out; four class-name tweaks keep the existing tests green. Live e2e 14/14; 88 pages with no console errors and no sideways scroll on a phone; Lighthouse accessibility 100.

### 6 December, CET: round E14, the Assess 90-day plan leads with actions (914 tests)
The 90-day plan on the Assess page now names the action to take first, with the situation as the reason, the same wording as the diagnostic result, the pack and the report. A shared helper (`planAction` / `planReason`) is used in all of these.

### 6 December, CET: rounds E11 to E13, a diagnostic that does not look like an exam, "Not started" practice, lighter Validate page (912 tests)
1. **Diagnostic** (E11): the maturity level names no longer sit above the answer options. A level name appears only after the situation has an answer, in the quick and the full diagnostic.
2. **Missions** (E12): a mission with no answered situation reads "Practice: Not started" instead of level 1, on the Missions page, in the mission panel, the report table and the blueprint. Each mission score now carries an "assessed" flag, set where the level is worked out.
3. **Speed** (E13): the charting library no longer loads with the Validate and Quality pages. The category chart and the scorecard load on demand, after first paint, and not at all when the section is folded away on a phone. Validate drops from 587 to 491 KiB.

### 5 December evening, CET: rounds E1 to E10, owners for measures, figures that agree, a plainer pack (904 tests)
1. **Items held over from review B** (E1 to E3):
   - Every measure (KPI) has an owner: a column in the table, a field on the card, listed under the role's items and included in the Excel file. Deleting a role also clears it from registers, rules and measures.
   - The systems table edits product, classification and personal data in place, next to NIS2 and recovery.
   - The demo's past closes vary per data element and per measure, deterministically, so trends move instead of drawing a flat line.
2. **Figures that agree** (E4, E7, E10):
   - A new model's pack and report agree on seats: starter seats still to name are not counted as vacant. Maturity reads "Not assessed yet" until the diagnostic is answered.
   - Health reads out of 100 on Start here as in the pack. Measures are called "Measures (KPIs)" on the tab and the dashboard.
   - A mission nobody has assessed is no longer listed as a maturity gap. Halvard stays 38 / 50 / 7.
3. **A plainer pack** (E5, E6, E8, E9):
   - Decisions say what was delivered, in which mission, who delivered it and who can sign it off.
   - The 90-day plan lists actions to take, with the situation as the reason, in the pack, the report, Start here and the diagnostic result.
   - A line under the pack's headline figures says what date they are from and what they are compared with.
   - On a model with nothing to check, the risk section says "Nothing to check yet" in grey instead of a green all-clear.
4. **Tour**: the first-run tour no longer opens on a page-not-found.

### 5 December, CET: review-b rounds R9 to R14, tables for working users and three new client-side features (877 tests)
1. **Tables and quick edit** (R9, R10):
   - Measures and business rules can switch between cards and a table (remembered per browser, phones always get cards).
   - The measures table shows target, previous value, change and mission. Targets and manual values can be edited in place.
   - The rules table shows dimension, target, acceptable and minimum, pass rate, technical rules, monthly cost and linked data. All of these can be edited in place.
   - The systems table gains NIS2 scope and tested recovery columns, which can also be edited in place.
2. **Small gaps** (R11):
   - Folded RACI cards name who is consulted and who is told.
   - A new own model with no answers shows its starting numbers (roles named, critical data, systems, quality rules), each linking to where to add more.
3. **Policy exceptions register** (R12):
   - Fields: requester, reason, request and end dates, residual risk, approver, status. Each exception is linked to the Policy exception process.
   - Checks: past its end date, waiting for a decision, approved without an approver, self-approved, no end date, longer than a year.
   - Halvard has three entries: one inside its dates, one past its end date, one waiting.
   - CSV import and export use the same columns.
   - These checks show in the register and are not part of the health score, so health stays 38 / 50 / 7.
4. **One Excel file** (R13): every list and register in one .xlsx file, a sheet each plus a contents sheet. It is available from Registers and Export, written in the browser with no new dependency.
5. **History per asset** (R14):
   - Each period close now records the quality of every critical data element.
   - A data element in the lineage view, and a report in its register, show findings, open issues and quality at each close and now.

### 5 December, CET: review-b rounds R4 to R8, fixes and a board-ready committee pack (861 tests)
1. **Fixes** (R4 to R6):
   - Page descriptions no longer name the demo company.
   - The two fast-refresh lint warnings are gone: helpers moved to `lib/label-cells.ts` and `components/gov/empty-icons.ts`.
   - The finished example carries `example: "nordvik"`, so Start here marks its tile Open now and the header names the company. Older saved copies get the mark when they load.
   - Currency is never a silent relabel. The demo always shows euros. An own model warns that typed amounts are not converted when the currency changes, and cost totals outside euros say so.
2. **Committee pack** (R7, R8):
   - **Page 1:** five figures including the cost of poor quality (€89,500 a month, was €100,000), and a cost sentence with the top three drivers and the owner with the largest share.
   - **Decisions:** up to five decisions for the committee. Vacant seats come first, with what they leave uncovered.
   - **Plan:** the next 90 days.
   - **What changed:** defaults to the last closed period (health, cost, issues, findings, measures that moved). A saved file is now a secondary comparison.
   - **Regulatory risk:** a traffic light worked out from the engines: certified reports on red data, uncertified board or regulator reports, personal data outside Article 30, serious AI rule gaps, NIS2 recovery, retention.
   - **Findings and ownership:** each finding is listed once. Gaps in ownership are named in the body.
   - **Appendix:** the full role matrix moves to an appendix that prints landscape at 8pt.
   - Health is unchanged (38 / 50 / 7).

### 5 December, CET: review-b rounds R1 to R3, measures, retention, AI Act and Article 30 corrected (850 tests)
1. **Measures** (R1): the steward measure is now "Stewards with enough time for governance": steward seats with a named person at 50% or more availability, higher is better (Halvard 67%, because the Finance steward at 40% shows Low capacity). A vacant seat or 0% counts against it. Its history is no longer rescaled. Older saved demos are renamed, and their period points from the old scale are dropped. Lineage coverage now averages every critical data element. The finished example's flows carry margin, price and safety stock end to end, so it shows 88% against an 85% target.
2. **Retention and AI Act** (R2): batch and lot records are a normal 15-year archive with an evidenced archive run, not a legal hold. Archive rules talk about archive runs, and legal hold is explained as being only for a lawsuit, investigation or audit under way. The Art. 27 impact assessment is asked for only when the rule says it applies: a public body, a private provider of public services, or credit scoring or life and health insurance pricing. The Art. 26 duties stay (7 of 7 by default).
3. **Article 30** (R3): a processor record asks for the Art. 30(2) fields (each controller and what is done for it, transfers, security), and the checks follow 30(2). The Art. 9 condition is a choice of 9(2)(a) to (j) or not applicable; older free text that names a letter still counts. Halvard gains a complete employee administration and payroll record (health data under 9(2)(b)). Health is unchanged (38 / 50 / 7).

### 5 December, CET: day round D14, roles show staffing, cover and workload at a glance (842 tests)
1. **Roles** (D14): the roles tab opens with how many roles have a person, how many are vacant and how many of those have no backup cover, the governance time available in full-time equivalents, roles below half availability or without a backup, roles named on nothing yet, and the role named on the most items. Each role shows how many items it is named on (processes, decisions, terms, data, controls and more), on desktop and phone.

### 5 December, CET: day rounds D12 and D13, systems and decision rights show their gaps at a glance (841 tests)
1. **Systems** (D12): the systems register opens with a summary line, gains a "Data it holds" column, renames the person column to Custodian (it was always the custodian, not the owner) and shows the technology under each system's name.
2. **Decision rights** (D13): the tab opens with how many decisions are held by how many roles, how many need attention and which role most escalations go to. A new Check column flags each decision whose owner or escalation role is vacant, that escalates to itself, or that has no threshold.

### 5 December, CET: day rounds D10 and D11, the committee view and Start here pick up controls and deadlines (839 tests)
1. **Steering report** (D10): the summary goes from four figures to eight: roles with a person, controls working (with findings and overdue or untested), measures on target (with off target) and open issues past their deadline join maturity, mission coverage, critical data owned and open issues.
2. **Start here** (D11): "Needs attention" also lists controls that are not effective or overdue for a test, and issues past their deadline. Each line links to its page (Missions, Controls, Quality) instead of one "Open Missions" button.

### 5 December, CET: day rounds D8 and D9, controls and measures show whether they work (837 tests)
1. **Control testing** (D8): each control can record the day it was last performed or tested and what the test found (effective, partly effective, not effective). The control framework opens with a strip: effective, partly effective, not effective, test overdue (past its frequency plus a quarter of grace; event-driven and continuous controls are sampled quarterly) and not tested yet. Each control shows its "Last test", and gaps name a first test, an overdue test or a fix and retest. Halvard: 10 effective, 4 partly, 1 not effective (board reports from certified datasets), 2 overdue (lineage attestation, ownership matrix), 1 not tested (the new AI data rules review), in line with the rest of the demo. The finished example is all effective. Older saved demos get the same dates. Health is unchanged (38).
2. **Measures** (D9): the KPI tab opens with on target, close to target, off target, improving and getting worse; off-target measures come first, and each one says whether it is better or worse than its previous value. The blueprint's Controls table gains a "Last test" column, and the output register sums up the last tests.

### 5 December, CET midday: day round D7 (+ D7b), figures agree across pages (831 tests)
1. **Quality cost reconciles with Missions**: "Cost while open" (open issues, €82,000 a month for Halvard) now says what failing rules add (€7,500) and links the total (€89,500), which is the figure Missions shows by owner. The link is underlined so it does not rely on colour (D7b; Lighthouse accessibility back to 100).
2. **Start here**: the roles tile says "1 vacant, with no backup cover" instead of "1 without a backup", which read as if it contradicted the Operating model's "Roles without a backup: 4" (all roles, held or not).
3. **Export**: "1 stress-test run" instead of "1 runs". A scan of the rendered text on every route found nothing else of this kind.

### 5 December, CET late morning: day rounds D5 and D6, a credible roadmap and register gaps at a glance (830 tests)
1. **Roadmap** (D5): the twelve-month roadmap is ranked by urgency (vacant accountable roles, serious practice gaps, outputs waiting for review or sign-off, then outputs to create, weakest missions first) and each phase is capped, so the first quarter fits one data office. Drafts are signed off per mission ("Approve 5 drafted outputs", with the list in the line below) instead of one card each. Halvard goes from 18 / 1 / 22 items to 10 / 9 / 6, and signing off an existing draft no longer waits until months 6 to 12. Acronyms keep their case ("DQ scorecard").
2. **Registers** (D6): each register tab carries a red count of entries that still have something to complete, and one line under the tabs gives the total (17 entries across 6 registers for Halvard). The cards and the counts use one shared set of checks. Data contracts read as contracts out of flows (5/16).

### 5 December, CET morning: day rounds D3 and D4, key figures on the Operating model and Quality pages (825 tests)
1. **Operating model** (D3): a key-figure strip leads the page: organisation model, governance bodies, roles with a person (vacant in red), roles without a backup and critical data with an owner. On a phone the folded sections show their summary in red when something needs a person (vacant roles, critical data without an owner).
2. **Quality** (D4): five figures above the issue list: open issues with the critical and high mix, past the deadline (plus how many fall due in the next 36 hours), open with no owner, estimated cost per month while open, and closed with the median days from logged to closed. The duplicate "open" and "SLA breached" chips are gone; the "without owner" filter link stays.

### 5 December, CET morning: day rounds D1 and D2, at-a-glance figures come back (823 tests)
1. **Start here** (D1): "How you are doing" now shows six figures without a click: model health, critical data with an owner, open data issues, mission coverage (with weak missions), roles with a person (vacant and without a backup) and AI data rules in good shape. The top three weaknesses sit under it with Details and Fix, so the gaps are visible before "Show the full dashboard". The full dashboard no longer repeats the weakness list.
2. **Workflows** (D2): a summary strip (workflows and steps, workflows with a critical issue, steps with a vacant owner, steps with no escalation, workflows over the compliance window); each workflow in the list shows steps, end-to-end hours (red when over the window) and issue count; a legend explains the dots; step cards wrap instead of scrolling sideways, and stack full width on a phone.

### 5 December, 09:45 CET: Lovable committee pack (817 tests)
1. **Committee pack**: a board-ready pack with a cover, figure strip, executive summary of the decisions needed, page breaks and an A4 owner matrix at 12 px. On a phone the top findings skip the five already-shown decisions and sit tighter; there is one heading and no sector line. Desktop 2150 -> 3312 px, phone 3318 -> 4373. The vite/tanstack-config dependency bump was left out.

### 5 December, 05:59 CET: night round B39, who does what leads with the problems (814 tests)
1. **RACI by process**: processes that need attention come first and stay open; healthy ones fold to one line (who answers, who does the work, how many consulted and told) with "Change" and "Done"; print still shows every process in full. Desktop 3990 -> about 2150 px, phone 5727 -> about 3490.

### 5 December, 05:42 CET: night rounds B37 and B38, glossary letter bar and roles on a phone (812 tests)
1. **Glossary**: the letter bar sticks under the header (scrolls sideways on a phone) and a jump lands below it.
2. **Roles on a phone**: one row per role (name, holder, availability, body, and the gap as a badge); tap to edit in the side panel, remove is named. Phone 2839 -> about 1110 px.

### 5 December, 05:24 CET: night rounds B35 and B36, where to start and a shorter export (808 tests)
1. **Where to start** (Diagnose and the 3-minute check): each item names its situation, its mission and whether it is a quick win, instead of a row of mission names; long cells show four with "Show more"; the separate quick-wins list is gone because they are marked in place.
2. **Export**: the platform mapping shows the first eight entities with "Show all"; the raw JSON preview stays on larger screens. Phone 2813 -> about 1720 px.

### 5 December, 05:06 CET: night round B34, the operating model says what is on it (804 tests)
1. **Operating model**: a line under the tabs jumps to the model, the structure, who answers for what and critical data, each with its count; critical data without an owner shows in red.

### 5 December, 04:57 CET: night rounds B31 and B32, keyboard and a 12 px minimum (803 tests)
1. **Keyboard**: the Missions drawer closes with Escape, puts focus on Close and is announced as a dialog; board cards and stress-test scenarios open from a real button (scenario buttons say which one is selected).
2. **Legibility**: no text below 12 px anywhere in the app, badges included.

### 5 December, 04:39 CET: night rounds B29 and B30, compact stats and the health tile (798 tests)
1. **Adoption, change and protection**: stats sit two or three per row on a phone and communications are a list. Change phone 2491 -> 2038 px, protection 2094 -> 1882.
2. **Start here on a phone**: the model health tile spans the full width so the number and its explanation read together.

### 5 December, 04:21 CET: night rounds B27 and B28, board and data contracts (793 tests)
1. **Data quality board**: the Closed column shows the latest three with "Show all closed"; labels at 12 px and on one line. Desktop 3022 -> 942 px, phone 3963 -> 2441.
2. **Data contracts**: each contract reads first (dataset, producer, consumer, terms on one line) and opens in a side panel to edit. Desktop 4050 -> 2398 px, phone 5501 -> 3665.

### 5 December, 04:10 CET: night rounds B25 and B26, scorecard and decision rights on a phone (788 tests)
1. **Data quality scorecard on a phone**: one row per dimension instead of a wide table, stats two per row, chart ticks at 12 px. Phone 3368 -> 2488 px.
2. **Decision rights on a phone**: each right reads first (decision, who decides, who is consulted) with "Edit" in place; delete buttons name what they delete. Phone 2192 -> 1904 px.

### 5 December, 03:50 CET: night rounds B23 and B24, issues and AI rules on a phone (783 tests)
1. **Data quality issues on a phone**: a compact list (title, severity, owner, status on two lines) replaces the wide table. Phone 3237 -> 1937 px.
2. **AI rules on a phone**: the primer lead shows two lines and the GDPR note stays on larger screens. Phone 3940 -> 3750 px.

### 5 December, 03:16 CET: night rounds B21 and B22, rule facts on a phone and one date format (777 tests)
1. **Data quality rules, registers and retention on a phone**: the facts under each row read as label | value lines instead of a wrapped paragraph. Rules phone 4653 -> 4373 px, registers 2287 -> 2101, retention 2238 -> 2114.
2. **Dates**: simulations and data quality issues use one shared day and day-time format; the Missions owner cost grid no longer leaves a lonely card on the last row.

### 5 December, 02:59 CET: night rounds B19 and B20, report tables and About on a phone (770 tests)
1. **Steering committee report**: long tables show five rows on screen with "Show all N" (issues, gaps, data quality, AI rules, decisions, cost owners); missions, registers and the 90-day plan stay whole; printing always includes every row. Desktop 6192 -> 5501 px.
2. **About on a phone**: "What it does" is a divided list instead of six cards; each regulation note shows two lines with "Read more". Phone 4048 -> 3417 px.

### 5 December, 02:30 CET: night rounds B17 and B18, blueprint on a phone and legible badges (763 tests)
1. **Blueprint on a phone**: the contents list is hidden below large screens (the section headings already are the contents) and padding is tighter.
2. **12 px minimum for badges and labels**: severity and gap badges, diagnostic plan tags, report figure labels and footer, ownership labels on Configure, the bias screen note and roadmap tags. Share of sub-12 px text on phones: Configure 19.7% -> 0.9%, Diagnose 16.1% -> 1.6%, Protect, Report and Roadmap to 0%.

### 5 December, 02:08 CET: night rounds B15 and B16, legibility and export mapping (754 tests)
1. **Legible text on phones**: data contracts details, the RACI phone section of Design and the export preview are 12 px. Lineage systems off the selected path are dashed and muted instead of faded (contrast; Lighthouse accessibility 100 on Lineage).
2. **Export > platform mapping**: pick Collibra, OpenMetadata or Microsoft Purview and read that platform's mapping in one three-column table.

### 5 December, 01:47 CET: night rounds B13 and B14, roadmap and systems catalogue (749 tests)
1. **Roadmap**: the 90-day plan shows three items per 30-day window with the rest under "Show all" (all printed); long explanations clamp to two lines; three items per phase on a phone.
2. **Catalogue > Systems on a phone**: one line per system (name, layer and product, owner, check) with Edit and Delete icon buttons, instead of a sideways table. Field help text is 12 px.

### 5 December, 01:25 CET: night rounds B11 and B12, AI data rules and Review read as decision lists (745 tests)
1. **AI data rules** read in decision order: decisions, then gaps (worst first, five at a time, "Track it" on one line), then approved tools (read view first, edit on request). On a phone each source is one line with a decision picker instead of a sideways matrix.
2. **Review** is a triage list: each finding shows title, fix and owner; evidence and impact fold under "Why it matters". Printing still includes the full text. Desktop height 3036 -> 2276 px, phone 3423 -> 2847 px.
3. Test fix: the time-of-day findings test used a pinned date and failed from 5 December; it now uses the real day.

### 5 December, 00:50 CET: night rounds B9 and B10, systems and lineage hops from a spreadsheet (740 tests)
1. **Import > Systems**: Name, Layer, Kind, Technology, Owner, Classification, Personal data, Recovery tested, NIS2. Same preview, notes, "create missing owners" and opt-in update in place as the registers (`engine/register-import.ts`). Download spreadsheet on Catalogue > Systems; the export round-trips.
2. **Import > Data flows**: one row per lineage hop (From, To, Mode, Controlled, Data elements). New hops are added, existing ones unchanged or updated on request, unknown systems skipped with a pointer to import them first, unknown data elements noted (never wiping links). Download all hops on Catalogue > Lineage. With systems imported first, the Halvard export rebuilds the lineage in an empty model.

### 5 December, 00:30 CET: night rounds B7 and B8, master data survivorship and a foldable steering report (732 tests)
1. **Master data**: each master entity lists its key attributes with a survivorship rule (named system wins, most recent, most complete, most frequent, steward decides), the winning system and whether it is required; plus complete golden records % and the steward queue. Review raises a medium finding when a "named system wins" attribute has no system. The spreadsheet columns Key attributes, Complete % and Steward queue round-trip; update in place compares lists of records in full (`engine/update-plan.ts`).
2. **Halvard**: customer, supplier and material carry attributes; health unchanged (38, 50 findings, 7 high). Demo edition 2026-12-05.2.
3. **Steering committee report**: "Report contents" with jump links to all 9 sections; on a phone sections 2 to 9 fold behind a one-line summary and open on tap or from a link; print shows everything.
4. **Who answers for what**: links underlined (contrast in running text).

### 4 December, 23:55 CET: night rounds B5 and B6, read-first rules and a readable RACI (722 tests)
1. **Quality rules, controls, measures**: business and technical rules, controls and KPIs read first (the facts and a "To complete" line) and edit in a side drawer, like the registers. Shared `components/gov/ReadFirst.tsx`; controls and KPIs use a one-line dense card.
2. **Phones**: every paged list starts at 10 rows (`lib/paging.ts`, `stepFor`). Rules page 9,262 -> 4,662 px, controls 5,529 -> 2,432, KPIs 3,421 -> 2,158, glossary 6,987 -> 4,977, roles 4,694 -> 2,839, RACI 7,943 -> 5,693.
3. **Glossary**: letter bar; the longer explanation folds under "More".
4. **RACI table**: role names at 45 degrees instead of vertical; roles with no letter hidden behind a tick box.
5. **Critical data ownership**: elements without an owner first, 20 per page.
6. **Live**: Lighthouse phone 85 / desktop 100, accessibility 100, best practices 100 (legible 12 px labels on the read cards). Live e2e 14/14 after each round, zero console errors. Health unchanged (Halvard 38 / 50 / 7; Nordvik 100 / 0).

### 4 December, 23:15 CET: review round B4, Quality issues put what is due first (714 tests)
1. **Quality issues**: the table lists open issues by deadline, breached first; closed issues fold away behind "Show N closed issues". An issue title is a button, so it opens from the keyboard.
2. **Start here**: the health number says how it moved since the last closed period ("Up 3 since Q3 2026", or "No change").
3. **Accessibility**: one main landmark per page (the sidebar inset is a div).
4. **Live**: Lighthouse phone 84 / desktop 100 / accessibility 100, 492 KiB. Live e2e 14/14, zero console errors. Health unchanged (Halvard 38 / 50 / 7; Nordvik 100 / 0).

### 4 December, 23:00 CET: review round B3, every register reads first (710 tests)
1. **Registers**: master data, code lists, retention rules, certified reports and documents now read like the processing records: a card with the facts that matter (owner, system, review date, duplicates, legal hold, approver) and a "To complete" line naming what is missing. Edit opens a side drawer with every field; each saves when you leave it.
2. **Phone**: the facts sit two to a row; a report lists its first three critical data elements and how many more.
3. **Unchanged**: data contracts and the change log keep their own layout.
4. **Live**: Lighthouse phone 85 on Registers, 87 on Start here, accessibility 100. Live e2e 14/14 on the second run (the first run's opening step timed out on a slow first page load and passed on the rerun), zero console errors.

### 4 December, 22:51 CET: review round C2, manufacturing quality rules, AI tool terms, deployer duties (710 tests)
1. **Halvard quality rules on plant data**: five business rules on material number, bill of materials, plant, batch and yield, two of them measured by technical rules in the MDM hub and the MES. The demo stays messy: health 38 (was 40), 50 findings (was 48), 7 critical. Nordvik stays 100 with no findings.
2. **Measured or typed in**: a business rule with no technical rule says its result is typed in, not measured; the report says how many results are measured and how many typed in.
3. **AI tools**: each tool records its data processing agreement, whether the vendor trains on your inputs and how long it keeps prompts. Personal or confidential data sent to a tool without a signed agreement is a high finding; a vendor that may train on it is a medium one.
4. **EU AI Act, deployer side**: a high-risk use where you are the deployer gets the Article 26(1), (2), (4), (5), (6), (7), (11) and Article 27 duties as a checklist, with one finding until all are confirmed. The guide cites Article 10 for providers and Article 26(4) for deployers.
5. **Currency**: cost estimates in EUR, PLN, SEK, NOK, GBP or CHF (shown, not converted). Demo edition 2026-12-05.1, so returning visitors are offered the refresh.
6. **Live**: Lighthouse phone 87 / desktop 100 / accessibility 100, 492 KiB. Live e2e 14/14, zero console errors.

### 4 December, 22:33 CET: review round B2+C1, one importer and the full Article 30 record (697 tests)
1. **Import**: one page, one choice of sheet: the six catalogue sheets and the register sheets sit in the same list. Every register has a "Try it with the sample" button; owners named in the sheet that do not exist yet can be created as roles in the same step.
2. **Records of processing**: each record reads first (role, lawful basis, owner, how long it is kept, DPIA, transfers, special categories) with a "To complete" line; Edit opens a side drawer with every field.
3. **GDPR Art. 30 fields added**: controller and DPO contact, controller or processor, special categories with the Art. 9 condition, and the safeguard for transfers outside the EEA. Review raises a high finding for special-category data with no Art. 9 condition and for a transfer with no safeguard. The processing spreadsheet has the new columns.
4. **Demo**: Halvard records filled with contacts; the marketing transfer uses the EU-US Data Privacy Framework (adequacy). Nordvik employee records carry health data under Art. 9(2)(b). Health unchanged (Halvard 40, Nordvik 100).
5. **Live**: Lighthouse phone 85 / desktop 100 / accessibility 100, 489 KiB. Live e2e 14/14, zero console errors.

### 4 December, 22:20 CET: review round B1, ways in and phone tables (690 tests)
1. **Start here**: three equal ways in, side by side: the messy Halvard demo, the finished Nordvik example, and your own company (the 3-minute check or an empty model). The one open now is marked. On a phone each is one line.
2. **After the check**: an own model with answers and no critical data is offered, once, starter processes and critical data elements for its weakest area (owners left empty on purpose so Review asks for them).
3. **Phone**: business and technical rules, controls, KPIs, data quality issues, stress-test runs, ethics reviews, the communication plan and the scorecard become one card per row; column names are copied onto each value.
4. **Consistency**: Protect and Change use the shared section header, empty state and status pill. The demo banner is one short line; the Demo tag in the header is gone (the subtitle says it).
5. **Registers**: three groups of three: Shared data (master data, code lists, data contracts), Privacy and records, Proof (certified reports, traceability, change log).
6. **Live**: Lighthouse phone 85 / desktop 100 / accessibility 100, 489 KiB. Live e2e 14/14, zero console errors on 34 pages on desktop and phone.

### 4 December, 21:42 CET: review round A, fixes and facts (683 tests)
1. **Rules**: a technical rule's owner now sits in the "System · technical owner" column. A CDE whose minimum / acceptable / target levels are out of order is flagged on the rule and in Review ("Levels out of order").
2. **Facts**: customer and supplier processing records give the same retention as the schedule (contact details 6 years after the contract, invoices 10 years). NIS2 scope wording follows Article 2(1) (size cap with partner and linked companies) and names the size-independent cases of Article 2(2).
3. **Lineage**: end-to-end now needs every source that feeds a CDE to reach a report, not just one path.
4. **Measures**: the sparkline uses closed-period values when two or more exist. In the Nordvik example the stored KPI value equals the live one. Start here says Nordvik has "all but two reviewed" (two stay in the review queue on purpose).
5. **Housekeeping**: new records get collision-free ids; a saved stress-test run writes a change-log line (period close and recall drill already did). AI-rule normalisation lost two checks that did nothing.
6. **Live**: Lighthouse phone 86 / desktop 100 / accessibility 100, 487 KiB. Live e2e 14/14, zero console errors.

### 4 December, 20:57 CET: visual refresh of shared components (671 tests)
1. **Look**: slightly larger corner radius, a softer border colour and a light card shadow. Section titles and the page title use a tighter tracking and a consistent size. Table headers are small-caps uppercase with a little more padding. Badges are pills.
2. **Scope**: tokens and shared primitives only (card, table, badge, button, page header). No logic, route or store change.
3. **Live**: Lighthouse phone 87 / desktop 100 / accessibility 100, 486 KiB — same as before the refresh. Contrast passes. No sideways scroll on the phone. Live e2e 14/14, zero console errors.

### 4 December, 19:40 CET: second UX pass and a simpler Start here (671 tests)
1. **Start here**: three headline numbers (model health, critical data with an owner, open data issues) instead of five; maturity and last stress-test sit in the full dashboard. The three phases are one strip; the six-step checklist is behind "Show the checklist (n of 6 done)"; "Take the tour" stays beside it. A brand-new own model shows only its names, one next step, the three-step strip and the spreadsheet link; "Switch model" holds "Load the demo" and the completed example.
2. **Menu**: the Plan group is folded by default, like Use & adoption and Help. The group holding the current page opens by itself.
3. **Phone**: Roles, data element ownership, decision rights and the glossary list become one card per row; on the Operating model page and Review, long sections start folded behind one line (they open by themselves when you arrive through a filter or a link to them); Review shows three findings per severity first and its category chips scroll in one line; finding rows keep their buttons on a line of their own.
4. **Touch targets**: buttons, tabs, fields, remove buttons, switches and checkboxes on the phone are 32 px or more (checked on 16 pages).
5. **Empty states** carry a small picture chosen from the title and one clear action (the lineage, recall and glossary-search states gained one).

### 4 December, 19:00 CET: first UX and UI pass (664 tests)
1. **Phone**: the demo banner is two lines instead of four (the long wording stays on desktop); tab rows scroll sideways in one line instead of wrapping to three; headline numbers on Missions, Glossary and AI rules sit two across; the committee-pack matrix scrolls inside its own box instead of widening the page. No page now scrolls sideways on a 390 px screen.
2. **Touch targets**: banner links, "Learn more", the menu button and the Review filter chips are taller on the phone. Banner links are underlined so they read as links.
3. **Navigation**: the menu group "Usage" is now "Use & adoption". The Report page links to the short committee pack.
4. Keyboard: every sidebar stop shows a focus ring and a skip link comes first (checked live).

### 4 December, 18:55 CET: committee pack and owner filters (664 tests)
1. **Committee pack** (menu ⋯, "Committee pack (print)", `/pack`): one printable page with the health summary, top findings, "What changed" against a saved file you choose, and "Who answers for what". Print CSS only; checked as a real PDF on the live site.
2. **Owner filter** on the Glossary, Data elements and Registers lists (dropdown and `?owner=`); it matches the owner or the steward. Matrix cells open those filtered lists.

### 4 December, 18:25 CET: update-in-place import (opt-in), clickable "Who answers for what", print view (651 tests)
1. **Update existing** on the Import page (glossary terms, data elements) and on the Registers card (processing records, retention rules, master data, code lists, reports, documents). Rows are matched by name. The preview reads "N to add, M to update (F fields changed), K unchanged" and, with the toggle on, lists old value to new value per field. The toggle is off by default: matching rows are skipped as before. Only columns present in the sheet with a filled cell are compared; an empty cell never clears a field; an unknown owner, status or data element keeps the old value with a note. Data contracts stay add-only. An export of the same model re-imports as nothing to update (tested for every kind). Code: `src/domain/engine/update-plan.ts`, `planUpdate` in `sheet-import.ts`, `planRegisterUpdate` / `applyRegisterUpdates` in `register-import.ts`, `src/components/gov/UpdateOptIn.tsx`.
2. **Who answers for what**: each number in the matrix (role by type, row total, "No owner") opens the list of those items in place, each a link.
3. **Print** button on that card prints only the card (landscape, whole matrix, full list of unowned items, company and date line); plain print CSS, no PDF library (`print-team` rules in `src/styles.css`).
4. Mirror script copies every changed file (not only `src`); HANDOVER is pushed last.

### 4 December, 17:40 CET: import processing, retention and contracts; grouped import notes; "Who answers for what" (633 tests)
1. **Registers import** now also takes processing records, retention rules and data contracts. Processing and retention use the export columns (lawful basis by id or label, DPIA and disposal action values, retention rules linked to processing records by name, so import processing first). A contract is set on an existing flow (From and To systems) that has no contract yet; rows with status none, an unknown flow or a flow that already has a contract are skipped with the reason. The downloaded contract template names a real flow of the current model (`registerTemplate` in `src/domain/engine/register-import.ts`).
2. **Grouped notes**: a repeated note on both importers becomes one line with its rows ("Owner X matches no role (rows 2, 3 and 7)"; `src/domain/engine/import-notes.ts`). The summary counts distinct notes.
3. **Who answers for what** (Operating model): every role against each type of thing it owns or looks after, a "No owner" line, the list of items nobody answers for (with links), and a spreadsheet download (`src/domain/engine/team-view.ts`). Closed quality issues and contracts with status none are not counted as unowned.
4. **Tests**: default test timeout 30 s and async-wait 5 s, so the suite stays stable on a loaded machine.

### 4 December, 17:05 CET: my items by role, a copyable summary of "What changed", add rows to registers from a spreadsheet (621 tests)
1. **My items**: the role sheet (Operating model, Roles) lists everything the role is named on (owner, steward, custodian, escalation, issues), grouped by type, each a link to the filtered record, with a list download (`roleItems` in `src/domain/engine/roles.ts`).
2. **What changed**: "Copy a short summary" puts a plain-text note on the clipboard (headline, health/maturity/findings, one line per changed area) for a committee note or email (`diffDigest`).
3. **Registers import** (Import page, last card): add rows to master data, code lists, reports and documents from a CSV or pasted table. The columns are those the register exports write, so an exported file imports into another model (tested field by field). Existing names are skipped; unknown owners, systems and data elements become notes (`src/domain/engine/register-import.ts`).

### 4 December, 16:35 CET: spreadsheet export of the glossary, data elements and registers; owner and status filters (607 tests)
1. **Download spreadsheet** on the glossary, the data elements list, and each Registers list (except the change log, which already had CSV). Files are Excel-friendly (UTF-8 BOM, CRLF). Glossary and data-element columns match the import templates, so a saved file can be imported again.
2. **Registers** lists have Owner and (where it applies) Status dropdowns next to the search: All owners, No owner, or a role; All statuses or a status.

### 4 December, 16:08 CET: what to do next after an import; registers find records by owner and status (601 tests)
1. **After an import**, the confirmation shows up to three next steps read from the model as it is now (`src/domain/engine/after-import.ts`): import the other kind, elements with no owner or little lineage, terms with no owner, elements with no approved term, terms still in draft, then Review. The "Import terms" step switches the page in place.
2. **Registers** search also matches the owner's role name, the words "no owner" and, for reports and documents, the status.

### 4 December, 15:50 CET: "What changed since a saved file", Quick search for Controls & KPIs and data flows (593 tests)
1. **What changed** (`src/domain/engine/compare.ts`, `CompareCard`, on the Export page and in the ⋯ menu): choose a saved model file and see what was added, removed or changed since then (glossary terms, data elements, roles and people, processes, systems, issues, quality rules, AI rules, master data, reports, documents), with health, maturity and open findings before and after, and a CSV download. Read-only: nothing is opened or replaced. Records are matched by id, so a rename is one change.
2. **Quick search** finds workflows, controls, KPIs and data flows/contracts and opens them filtered. Controls and KPIs tables got search and paging; the workflow named in `?q=` is selected.

### 4 December, 15:40 CET: search on lineage, registers and quality rules; Quick search covers registers; filled import sample (581 tests)
1. **Registers**: a search box and "Show 20 more" on all seven card lists (master data, code lists, processing, retention, reports, data contracts, documents). `src/lib/filtered-list.ts`, `ListControls`.
2. **Catalogue lineage**: "Find a data element" narrows the picker (first 100 matches, the selected one always kept).
3. **Quality rules** (Controls & KPIs): search box; a name that is only a technical rule opens the technical list.
4. **Quick search** also finds master data, code lists, processing records, retention rules, reports, documents and quality rules, and opens that register or tab filtered to the name.
5. **Import**: "Download a filled sample" and "Try it with the sample" for terms and data elements. Owners use the starter role names, so every row matches on a new model.

### 4 December, 15:30 CET: search on the Operating model lists, Quick search opens the exact record, lazy search dialog (571 tests)
1. **Operating model search**: data element ownership gets a search box and a "Without an owner (N)" switch; Roles and RACI processes get search boxes. The boxes show above 6 rows, or whenever the address carries `?q=`.
2. **Quick search deep links** (`src/lib/url-query.ts`): a data element opens the ownership table filtered to it; a role or process opens its filtered list; an issue opens (`/dq-issues?issue=ID`); an AI rule opens its editor (`/ai-rules?rule=ID`). Closing clears the id from the address.
3. **Lazy dialog**: the Quick search dialog (cmdk plus the search engine) is a separate chunk loaded the first time it is opened.

### 4 December, 15:20 CET: backup reminder, Quick search, empty model not scored (560 tests)
1. **Backup reminder** (`src/lib/backup.ts`, `BackupNudge`): for a person's own model, a header button "Save a copy · N unsaved" appears after 10 changes that exist only in this browser, or one change older than two weeks. It saves the model file and resets. The browser keeps only a version number and a date (`govos-last-file-save`), no model content.
2. **Quick search** (`src/domain/engine/search.ts`, `QuickSearch`): header button and Ctrl/Cmd+K find pages, glossary terms, data elements, systems, roles and people, processes, issues and AI rules by name. A glossary or system hit opens the filtered list (`/catalog?tab=…&q=…`).
3. **Empty model is not scored** (`src/domain/engine/health-readiness.ts`): the checks look at what exists, so an empty own model scored about 94. Review, Start here, Blueprint and Report now say "Not scored yet" and what to add (a governance process, a critical data element). Demo and completed example are unaffected.

### 4 December, 12:10 CET: no cap on "Apply all simple fixes", "Show 50 more" on long lists (537 tests)
1. **Apply all simple fixes** (`applyAllAutoFixes`): no more 60-fix cap. It applies every fix found, looks again, and stops when no fix is left or a round no longer reduces the findings. Test: a 300-row import.
2. **Show 50 more.** Long lists show the first 50 rows, then "Show 50 more" or "Show all N" (back to 50 on a new search or filter; hidden in print). Applied to Catalogue terms and systems, Design critical-data-element ownership and Roles, and the RACI "By process" cards. Code: `lib/paging.ts`, `components/gov/paging.tsx`.

### 4 December, 11:45 CET: AI rules linked to data elements, responsibility matrix by process (531 tests)
From a design review (private #15). Demo edition → `2026-12-04.4`.
1. **AI rules ↔ critical data elements.** A rule names the critical data elements it covers (`cdeIds`). The rule form, the rules table and the Catalogue lineage tab show the links ("AI rules that apply"). Review has a new check, "No critical data elements linked", for rules that allow sensitive data. Deleting a data element removes it from every rule; older saved models migrate with an empty link list.
2. **Responsibility matrix.** Design → RACI opens on "By process": one card per process with a menu per role, add and remove, and plain warnings. "All roles table" is still there.
3. **Demo.** Halvard rules are linked to data elements, except Meeting recordings, left unlinked on purpose so the new check has something to show: 48 findings (`DEMO_SHIPPED.findings`). Nordvik's completed example is fully linked with no AI gap.

### 4 December, 11:10 CET: demo edition 2026-12-04.3
`DEMO_EDITION` → `2026-12-04.3` (private #53). Browsers holding a demo saved before the SLA time-of-day fix are offered a refresh. The r8 story test was updated to match.

### 4 December, 11:07 CET: link preview image, About credit, demo SLA time-of-day fix (515 tests)
1. **Link preview image.** `public/og-image.png` (1200×630). The home page (`/`) now carries og:image (+ width, height, alt), twitter:card `summary_large_image` and twitter:image, all with absolute URLs to https://governance-os.onrender.com/og-image.png. The root still sets no og:image. Test: `og-about.test.ts`.
2. **About.** A "Who is behind it" section: "Governance OS is built and maintained by Patrick Lens." No employer and no contact; the page never had one.
3. **Demo SLA fix.** The demo's dates are built from today at 09:00 UTC, and three issues (DQ-1048, DQ-1050, DQ-1052) are due "today". From 09:00 UTC on, they counted as breached, so every afternoon the demo read 50 findings instead of 47 and two tests failed. Resolution deadlines in the seed now run to 23:59:59 UTC of their day. Test: `sla-due-time-of-day.test.ts` (47 findings at six times of day).

### Overnight round 12: honest demo health line, "Apply fix to all N" on Review groups (4 December, 07:03 CET)
1. **Start here health line** (`engine/demo-size.ts`, `atDemoSize`). "Typical for a mid-sized manufacturer a year or two into governance" now shows only while the demo is close to its shipped size: at most 5 more data elements and terms than shipped (30 / 16), and 1–94 findings (47 shipped). After a bulk import, or for the completed example, the line reads just "N open, N critical". A test keeps the constants equal to the seed.
2. **"Apply fix to all N"** on a Review group whose findings all carry an auto-fix of the same kind (for example, assign the domain's data owner to 300 imported data elements).
   - A confirmation dialog names the fix, the count and the first names.
   - The fixes are then applied as one change, with one model version and one change-log entry (`applyFixes` in `engine/review-groups.ts`, store action `applyFixes`).
   - Mixed groups get no button.
   - Live: demo plus 300 data elements, 647 findings, one confirmed click, 347 findings.
3. 507 tests. Note: the existing "Apply all simple fixes (N)" on Review still applies at most 60 fixes per click (`applyAllAutoFixes` in validation.ts, a PR #15 file), so at scale its count overstates what one click does.

### Overnight round 11: scale test (300 terms + 300 data elements), Review groups repeated findings, import creates missing roles on request and links terms to data elements (4 December, 06:25 CET)
1. **Scale test.** I imported 300 glossary terms and 300 critical data elements through `/import` into the demo, then checked Start here, Catalogue, Review, Report, Missions, Operating model and Quality on desktop and phone (phone with 4× CPU slowdown).
   - No page errors and no sideways scroll. Each page settles in 0.9–2.1 s, and the report prints at 7 pages.
   - **Importer bug fixed:** every imported Approved term was due for review "today", so 134 terms were instantly "past its review date". An Approved term without a date is now due in a year, the same as approving it in the Catalogue. An optional "Review due" column takes YYYY-MM-DD or DD.MM.YYYY (`reviewDueFor`).
   - **Worst usability issue fixed:** Review turned into a wall of near-identical rows ("CDE … has no accountable owner" ×132, "no data steward" ×197, "Low lineage" ×199). Expanded, it was 94,507 px tall with 10,495 elements, and the demo's real critical gaps drowned in it. `engine/review-groups.ts` now groups findings that share severity, category and title pattern once there are 4 or more. A group shows a count, the first names, impact and fix, plus "Show the 132", which opens the findings 20 at a time with the same Open, Apply fix and owner links as before. One-offs are unchanged, and the demo Review reads exactly as before (test). Expanded at the same scale, Review is now 8,850 px and 1,387 elements.
   - Still heavy at this scale, both in PR #15 files, so left alone: Operating model on phone (28,573 px, about 1.2 s blocking time under 4× slowdown) and Catalogue (23,186 px on phone; no paging).
2. **Create missing roles, opt-in** (`createMissingRoles` in `engine/sheet-import.ts`).
   - The preview lists the owner and steward names that match no role, once each, most used first, with their rows.
   - An unticked box reads "Also create the N missing roles and assign them as owners or stewards". Ticked, each name becomes a role named as in the sheet, with no person yet (a starter role to fill, not a vacancy). It sits with the data owners when that body exists, with the most common domain of its rows, and is assigned to those rows.
   - The preview marks "(new role)", and the button reads "… and N roles". After adding, a link goes to Operating model > Roles to name the people.
   - Unticked, nothing changes. `applySheet` returns `{ added, roles }` and never changes the preview.
3. **"Data elements" column** for terms (also "CDEs", "Critical data elements", "Linked data elements"; never mistaken for the name column).
   - Names separated by ; or | are matched case-insensitively to critical data elements already in the model; duplicates are dropped.
   - An unknown name is not linked and gets a note: import the critical data elements first, then the terms.
   - The links count toward "CDEs linked to an approved term".
4. Live Lighthouse, phone: home 85–87, registers 79–84; desktop: 100 and 100; accessibility, best practices and SEO 100. Page bytes and scripts are identical to round 10; the box's CPU benchmark dropped (about 3,700 → about 2,500) after a restart. 501 tests. PR #15 (lovable-4dec-review) is untouched. This round no full merge simulation was possible (see the CHANGELOG): round 11 changed none of its files, and its new AI-rule findings carry no quoted name, so Review grouping does not affect them.

### Overnight round 10: report prints cleanly, "Open only" on Quality, model-wide findings explained, import from a spreadsheet (4 December, 05:33 CET)
1. **Report print check** (live PDF): sections now flow across pages, and only headings and intro lines are kept with what follows. Table headers repeat on each page, the background prints white, and the footer reads "Page N of M". Dates, DQ results and thresholds no longer wrap. The Certified reports headline uses plain singular and plural (`certifiedHeadline` in `engine/registers.ts`), and so do two evidence lines in `engine/knowledge.ts`. Halvard report: 7 pages down to 6.
2. **"Open only" on Quality** (`/dq-issues?owner=...&open=true`): a toggle hides Closed issues and is kept across tabs and when the owner chip is cleared. The "N without owner" badge and "See these on Quality →" on Missions open with it on. Halvard Sales Data Owner: 5 open of 13.
3. **Model-wide findings in one line** (report section 4, `unattributedLine` and `findingsUnattributedTop` in `engine/report.ts`). "Mostly" is used only when the named groups are more than half; otherwise it reads "Largest groups: …". Halvard: "28 more findings concern the model as a whole rather than one owner. Largest groups: AI data rules (6), RACI (3) and Certified reports (2)."
4. **Import from a spreadsheet** (`/import`, `engine/sheet-import.ts`). This is the fix for the worst point of a buyer review: an own model could only be filled one term or one critical data element at a time.
   - **Input:** paste from Excel (tabs) or a CSV (comma or semicolon).
   - **Columns:** any order; header aliases are recognised; only Name is required.
   - **Domains:** everyday words are mapped, and anything else goes to a chosen default with a note.
   - **Owners and stewards:** matched by role name or holder, otherwise left empty with a note.
   - **Checks:** "Approved" without a definition is imported as Draft; duplicate names are skipped; at most 2,000 rows; nothing is replaced.
   - **Preview:** shows notes for each row before anything is added. CSV templates can be downloaded.
   - **Links:** from the ⋯ menu (hidden when read-only), from Start here checklist step 4, and from the next-step card.
5. Live Lighthouse, phone: home 88, registers 87; desktop: 100 and 100; accessibility, best practices and SEO 100. 486 tests. PR #15 (lovable-4dec-review) still merges cleanly onto this main (502 tests). The round 10 model-wide test checks the computed counts, because PR #15 adds one AI-rules finding.

### Overnight round 9: owner filter on Quality, findings by owner in the report, Review opens on the filtered list (4 December, 05:13 CET)
1. **Owner filter on Quality** (`/dq-issues?owner=<role id>` or `owner=none`; `issueOwnerOf` and `issuesForOwner` in `engine/owner-focus.ts`): the table and the Kanban show one owner's issues (the issue owner, else the owner of its critical data element). A chip "Owner: X ×" clears the filter and keeps the tab. The "N without owner" badge links to `owner=none`, and the owner panel on Missions links with "See these on Quality →". The panel's open issues use the same function. Halvard "No owner": DQ-1042, DQ-1046, DQ-1050.
2. **Findings by owner** in report section 4 (`findingsByOwnerOf` in `engine/report.ts`): owner, findings, critical, high, worst first. Each owner links to Review filtered to that owner, and a line counts the findings that concern the model as a whole. It uses the same attribution as the owner panel and the Review filter, and a test checks that each row equals Review's filtered list. Halvard: No owner 8 (4 critical, 2 high); Sales Data Owner 4; Supply Chain Data Owner 1; Operations Data Owner 4; two stewards with 1 each; 28 model-wide.
3. **Phone pass** over the round 8 and 9 screens (Missions owner panel, Review, report owner table, recall drill card, Stress-test, Start here; all fit 390 px, no errors). Worst finding: "See these on Review" (and the report's owner links) landed a phone on the model-wide health score and chart, with the filtered list about two screens down, so the filter looked like it had not applied. With an owner filter, Review now scrolls the findings card into view on arrival (plain `/validate` is unchanged), and the category chips list only that owner's categories (the chart stays model-wide).
4. Live Lighthouse, phone: home 87–88, registers 86–87 (same first-load bytes as round 8; run-to-run spread); desktop: 100 and 100; accessibility, best practices and SEO 100. 469 tests. PR #15 (lovable-4dec-review) still merges cleanly onto this main (485 tests).

### Overnight round 8: one demo story, owner and Review linked both ways, printable recall call list, lighter home (4 December, 04:59 CET)
1. **Demo story** (`domain/seed.ts`, `seed-practice.ts`, `seed-delivery.ts`): the Halvard demo now has one past Stress-test run, 21 days ago, on "Critical DQ break 3 days before a statutory filing" (the same break as DQ-1041): score 40/100, resolved in 124 h against a 72 h deadline (resolved late). It is played with `simulate` against the seed itself, so Stress-test, Start here ("last stress-test 40") and the blueprint ("The most recent stress-test scored 40/100 (resolved late ...") agree. Missions now read as mid-maturity: the data quality strategy, initial assessment and improvement plan are delivered with evidence, so **Trust is the one Strong mission (70%)**, Decide 54% and Know 51% are Developing, Protect 42%, Estate 40% and Stick 30% are Weak (average 48%). Health 41, 47 findings (7 critical), EUR 89,500 a month and 2 items awaiting review are unchanged. `DEMO_EDITION` is now `2026-12-04.2`, so a demo saved before tonight shows the refresh banner. Test `overnight-r8-story.test.ts` checks the run, the mission spread and that the run moves no headline number.
2. **Owner and Review linked both ways** (`engine/owner-focus.ts`: `ownerOfFinding`, `findingsForOwner`, `ownerParam`): the owner panel on Missions links to **Review filtered to that owner** (`/validate?owner=<role id>` or `owner=none`; a chip "Owner: X ×" clears it), and every finding on Review that points at an owner shows "Owner: X →", opening that owner's panel on Missions (`/missions?owner=...#owner-focus`). Attribution is a heuristic, because findings carry no owner field: a missing-owner finding goes to "No owner"; otherwise a role named in the title, then the owner of a quoted or trailing data element, then the owner of a DQ issue id, then a role named in the evidence. The panel and the filtered Review use the same function, and a test checks that both lists are identical and every link round-trips. Halvard: "No owner" has 8 findings.
3. **Printable recall call list and drills in the report** (`recallPrintHtml` in `engine/traceability.ts`): **Print call list** on the recall drill card opens a one-page A4 landscape list (same rows as the CSV, weak spots highlighted, blank "Called / answer" column, typed values escaped) and opens the print dialog. Report section 6 lists the **last three recorded recall drills** (date, element and lot, result) once any exist.
4. **Lighter home on phones**: the engine and the demo seed only need each guide's shape, so `domain/guide-shapes.ts` holds the counts, owner and evidence check (3.6 KB gzipped). The 134 KB of guide text now loads only with Missions. `OWNER_ROLES` and `needsDeliveryCheck` moved there and are re-exported from `item-guides` (same API), and a drift test keeps the shapes equal to the guides. The unused query-cache provider is gone from root and router. Seed chunk 110 to 81 KB gzipped. Live Lighthouse, phone: home **88** (was 85), registers 88; desktop: 100 and 100; accessibility, best practices and SEO 100. Not 90: the biggest remaining first-load item is the Supabase client (about 58 KB gzipped), loaded by the auth provider, which was out of scope tonight. A static loading shell was tried and dropped (about 1 point, with a visible flash).
5. 458 tests. PR #15 (lovable-4dec-review) still merges cleanly onto this main (474 tests; the round 8 story test now compares with and without the run instead of pinning health at 41, because PR #15 moves demo health to 40).

### Overnight round 7: plan gaps without alarm, stale-demo refresh, recorded recall drills, owner drill-down (4 December, 04:30 CET)
1. **First-time-visitor pass** (live, desktop and phone, 16 pages). Worst finding: on Diagnose, the 90-day plan tagged 11 of 12 demo items with a red CRITICAL badge. That badge was the maturity gap (two levels below target), not a finding, so it contradicted the 7 critical findings on Review and brought back the "company in ruins" signal. Plan items on Diagnose and on the shared results page now show a neutral "N levels to target" badge (`GapBadge` in `components/gov/ui.tsx`), amber at two levels or more, with one line explaining it and pointing to Review for the model's own weak spots.
2. **Stale-demo banner** (`lib/demo-freshness.ts`): the demo edition is kept in its own localStorage key (`govos-demo-edition`), so the model type is unchanged. A browser with nothing saved is marked current before rehydrate; "Reset demo" marks current. A demo saved under an older edition shows a banner with **Refresh demo data** (reset to the current demo) or **Keep my copy**. Never shown for own models or signed-in cloud workspaces.
3. **Record this drill** on the recall drill card (`recallDrillEntry`, `recallDrills`, `recallDrillLine` in `engine/traceability.ts`; store action `recordRecallDrill`): a change-log entry in area "Recall drills" with the element, lot, since-date, systems to query and weak spots by system. The card shows the last drill; the Traceability row of report section 6 and the blueprint registers table end with "last recall drill <date>: ..." or "no recall drill recorded yet". Drills live in the change log, so the 400-entry cap applies.
4. **Owner drill-down on Missions** (`engine/owner-focus.ts`; `exposureOwnerOf` extracted in `engine/cost.ts`, same results): each card in the cost-by-owner list opens a panel with the owner's cost items (adding up to the card), open DQ issues, the critical data they own, findings that name the role, its data elements or its issues (worst first), and their work awaiting review. "No owner" lists the three unowned critical data elements, their three issues (EUR 36,300 a month) and the missing-owner findings.
5. Live Lighthouse, phone: home 85, registers 85; desktop: 99 and 100; accessibility, best practices and SEO 100. 441 tests. PR #15 (lovable-4dec-review) still merges cleanly onto this main (457 tests).

### Overnight round 6: believable demo, Start here clean-up, shorter menu, recall drill, cost per owner on Missions (4 December, 04:13 CET)
1. **Halvard demo recalibrated** to a typical mid-sized manufacturer a year or two into governance: health 9 to **41/100**, findings 81 to **47** (7 critical, 14 high, 21 medium, 5 low). The seven critical gaps: three critical data elements without an owner (Customer Segment, Inventory on Hand, Supplier Lead Time), DQ-1041 past its SLA, no Accountable on "Policy exception", the only Responsible on "Lineage attestation" vacant, and that workflow's dead-end attestation step. Each register keeps one or two teaching gaps; the rest of the data is filled in realistically (stewards, custodians, recovery tests, controlled flows, certified reports, document owners, AI rule owners and reviews). The calibration runs before lineage sync, KPI history alignment, cost estimates and period seeding, so the KPIs, cost trend, report, Review and Stress-test all show the same numbers: monthly cost of poor data quality EUR 129,500, 116,000, 100,000, now **89,500**; report "since last period" health 38 to 41. The AI data rules for meetings and HR keep their deliberate gaps, and the warehouse rule keeps its missing owner. Saved demos in a browser keep their old data, until it is reset ("Reset demo" in the ⋯ menu). New test `overnight-r6-demo.test.ts` locks the health band, the critical count, one or two gaps per register and the cross-page numbers.
2. **Start here**: the repeated intro sentence is gone; one primary action ("Assess your own company"), and "Start my own" is now the secondary "Start an empty model"; the demo health line reads "47 open, 7 critical, typical for a mid-sized manufacturer a year or two into governance". "Biggest gap to close" is unchanged.
3. **Shorter menu**: Diagnose sits under Start here; Usage and Help fold by default (`NavGroup` in `AppShell.tsx`, open state kept per group in localStorage, a group opens itself when it holds the current page, icons still show when the sidebar is collapsed).
4. **Recall drill** on Registers > Traceability (`recallCallList` in `engine/traceability.ts`, `recallCsv` in `engine/audit.ts`): enter a lot and a date, and the drill lists the systems to query in chain order, who runs each one, who answers for the data, the question to ask, and the weak spots (manual unreconciled hops, the end of the documented chain, no custodian). The list downloads as a CSV call list. Halvard batch/lot: Supplier portal, ERP, manufacturing execution, warehouse management; 2 weak spots.
5. **Cost per owner on Missions**: a section after the review queue lists the monthly exposure per owner ("No owner" in red) and links to the Quality scorecard.
6. Live Lighthouse, phone: home 84, registers 85; desktop: 99 and 99; accessibility, best practices and SEO are 100. 426 tests. PR #15 (lovable-4dec-review) still merges cleanly onto this main (442 tests).

### Overnight round 5: batch and lot traceability, change log export, version history, cost trend, 404 fix, registers navigation (4 December, 03:17 CET)
1. **Traceability** tab on Registers (`engine/traceability.ts`, `components/gov/TraceabilityView.tsx`): for any batch, lot, serial, material or SKU CDE, the chain of documented flows from supplier or raw material through plant systems to shipment, built from the existing flows and lineage. **Recall readiness**: ready when every path runs from a Source system to a Consumption system with no manual uncontrolled hop; at risk shows where the chain stops and which hops are manual. One high finding per at-risk chain ("is not recall-ready"), one medium when no chain is documented. Halvard: material/SKU ready; batch/lot at risk (manual supplier portal hop into ERP, chain stops at warehouse management). Nordvik gains a clean ERP, production execution, warehouse, transport chain for its lot number (`examples/nordvik-trace.ts`) and stays at 0 findings.
2. **Change log export**: Download CSV on the Change log tab (formula-safe cells). Version changes are logged as `version: a → b`.
3. **Blueprint section 18** "Changes since the last period" (or the last 30 days): a summary line and up to 40 entries.
4. **Document version history**: each document shows its history from the change log, following renames.
5. **Cost trend**: the Quality scorecard shows the monthly cost of poor data quality at each period close (last close per month, up to 12), then today. The Halvard demo has three closes a month apart: EUR 134,000, 120,000, 103,500, now 92,500. **Cost per owner** in report section 5: issue owner, else the CDE owner; rule owner, else the first CDE owner; "No owner" shown in red (Halvard: EUR 36,300 a month with no owner).
6. **404**: unknown paths go to a catch-all child route (`routes/$.tsx`), so the static shell hydrates without React error #418; the page shows inside the normal layout and is not indexed. Supabase lazy loading was skipped because the client is loaded by the auth provider.
7. **First-time-buyer pass**: Registers had nine flat tabs (four rows on a phone) and an outdated intro. Tabs are now grouped under Shared data, Privacy and records, Delivery and History; a phone shows one grouped picker. Two phone overflows fixed (cost card, master-data card headers).
8. Demo health 9/100 with 81 findings; Nordvik 100. Live Lighthouse, phone: home 86, registers 85; desktop: 100 and 100. 408 tests.

### Overnight round 4: documents register, change log, since last period, cost of poor data quality, regulatory refresh, save conflicts, self-hosted fonts (4 December, 02:51 CET)
1. **Documents and records** tab on Registers (`DocumentRecord`, `engine/documents.ts`): policy, standard, procedure, guideline or record with version, owner, approver, status, approval date, next review, location. Checks: no or vacant owner, review overdue (high for policies and standards), owner approves their own document, binding document not approved, approved with no review date. Approving sets the approval date and, if missing or past, a review date one year out. Included in the register summary, the steering report and the blueprint.
2. **Change log** (`engine/audit.ts`): every store edit and fix is diffed and logged (added, changed with the old and new value, removed, approved, sent back, period closed), capped at 400 entries in `ModelState.auditLog`. The **Changes** tab shows what changed since a chosen date (defaults to the last period close), filterable by kind, grouped by day.
3. **Since last period** (`engine/periods.ts`): "Close period" on the steering report stores a `PeriodSnapshot` (health, KPI values, open issues, findings, cost exposure; last 24 kept). Report section 2 shows health, KPI moves (better or worse by direction), issues opened and closed, gaps fixed and new, and the change in monthly cost. Sections renumbered 3-9.
4. **Cost of poor data quality** (`engine/cost.ts`): business rules and DQ issues take an optional monthly cost (EUR) and a driver (scrap, returns, late deliveries, rework, write-offs, manual effort, penalties). Exposure = open issues + breached business rules without an open linked issue, so nothing is counted twice. Shown as a card on the Quality scorecard and in report section 5. Halvard: EUR 92,500 a month (largest: supplier lead time in the wrong unit, EUR 22,000 of late deliveries); Nordvik: EUR 7,400.
5. **Regulatory content checked on EUR-Lex** (4 December): AI literacy (Art. 4) as amended by Regulation (EU) 2026/1744; transparency (Art. 50) from 2 August 2026; deployer duties for high-risk systems (Art. 26) and the fundamental rights impact assessment (Art. 27) from 2 December 2027 for Annex III uses; GDPR Art. 28 processor contracts for external AI tools; the NIS2 size test (Art. 2(1)). Primer links to the official texts.
6. **Cloud saves** (`lib/cloud/persist.ts`): optimistic concurrency on `updated_at`; saves to one workspace are queued. A save that finds the row changed elsewhere shows "Changed elsewhere" with **Reload theirs** or **Keep mine** in the workspace switcher. No database change.
7. **Speed**: IBM Plex fonts are self-hosted (`@fontsource`, latin subset, imported in `styles.css`); the Google Fonts request is gone. Live Lighthouse, phone: home 76 to 85, registers 79 to 86; desktop: 100 and 99.
8. The DQ issue sheet now fits a phone screen. Demo health is 13/100 with 78 findings (five new documents findings); Nordvik stays at 100. Saved demos receive documents, the change log, last period and cost estimates on load; own models do not. 380 tests.

### Overnight round 3: retention, certified reports, data contracts, lineage from flows (4 December, 01:44 CET)
1. **Registers page** (`routes/registers.tsx`, nav "Registers") gains three tabs:
   - **Retention schedule** (`RetentionRule`): record class, basis, months, trigger, action (delete / anonymise / archive / review), systems, processing records, owner, legal hold, last evidenced disposal.
   - **Certified reports** (`ReportAsset`): system, owner, audience (board / regulator / external / management / operational), CDEs, status and certification dates.
   - **Data contracts** on flows (`DataFlow.contract`): status, producer and consumer owners, schema, freshness, quality rules, version, change notice.
2. **Lineage from flows** (`engine/lineage.ts`): a CDE carried by documented flows gets 60 points when its hops reach from a Source system to a Consumption system (30 when the chain breaks) plus 40 x the share of reconciled hops. Synced on every edit and on load (`lineageSource: "flows" | "estimate"`), so every page shows the same number.
3. **Checks** (`lifecycleWeaknesses` in `engine/registers.ts`): retention without owner, system or evidenced disposal (older than 13 months; legal hold and review rules excused), personal-data systems outside the schedule; high-stakes reports not certified, expired certificates, certified reports built on red data; one aggregate finding for critical flows without an agreed contract, and agreed contracts with missing parts.
4. **Steering report** section 5 "Registers" and **blueprint** section 16 (open risks moved to 17) summarise all six registers (`registerSummary`, `engine/registers-doc.ts`). Export mapping adds retention, certified reports and data contracts.
5. **AI data rules**: a hint under Owner reads the domain from the source name (e.g. "Employee records" is HR data) and suggests that domain's business owner, or says to add one under Roles (`engine/ai-owner-hint.ts`). The AI-rule to CDE link is untouched.
6. **Speed**: the radar chart loads the charting library lazily (`components/gov/radar-chart.tsx`).
7. Demo: six retention rules and nine reports with deliberate gaps; Nordvik example stays clean. Saved demos receive them on load; own models do not. 353 tests.

### Overnight round 2: master and reference data, processing records, live KPIs (4 December, 00:53 CET)
1. **New page "Master & reference"** (`routes/registers.tsx`, nav group Data): three tabs. Master data entities have a system of record, an optional matching hub, consumers, owner, steward, CDEs, a match rule, a survivorship rule, and duplicates against the owner's tolerance. Code lists have a standard (ISO 4217, ISO 3166-1, UN/ECE Rec 20, Incoterms 2020 or Internal), owner, system, change process and review dates. Processing records follow GDPR Art. 30(1) and add the lawful basis (Art. 6) and the DPIA decision (Art. 35). Types: `MasterEntity`, `CodeList` and `ProcessingActivity` (optional on `ModelState`). Engine: `engine/registers.ts`. Demo data: `seed-registers.ts`.
2. **Halvard manufacturing data**: new role "Operations Data Owner" (Lukas Weber) and five CDEs: material/SKU, BOM version, plant and work centre, batch/lot, and yield/scrap. The Head of Data Governance no longer owns business CDEs; the Operations Data Owner covers purchase order value, safety stock and contract end date while the Supply Chain owner post is vacant. Deliberate gaps:
   - the supplier owner is vacant;
   - material has no survivorship rule;
   - the unit-of-measure list is overdue (behind DQ-1050);
   - the analytics lake holds personal data but has no processing record;
   - the marketing record has no retention.
3. **Checks** (Review):
   - register gaps;
   - personal-data systems with no processing record (high);
   - systems that may be in NIS2 scope without a custodian or a tested recovery are raised to high whatever their classification, citing Art. 21.
4. **KPIs from the issue log**: "closed within SLA" and "average resolution time" are now live metrics (`dq_sla_closure` and `dq_avg_resolution` in `engine/metrics.ts`). Closed demo issues use an SLA by severity (critical 5, high 10, medium 15, low 20 days). Every live KPI trend ends at today's value (`alignKpiHistory`).
5. **Rules behind the open critical issues**: `price_populated` (DQ-1041) and `leadtime_unit_valid` (DQ-1050), each with a technical rule. The demo now has 16 business rules and 12 technical rules.
6. **Empty model**: the empty model carries no demo processes. The Nordvik example adds the standard processes before its RACI and has complete registers.
7. **Saving and versions**:
   - a cloud save waiting for the debounce is now sent on pagehide, beforeunload, a hidden tab or a workspace switch (`CloudSync` in `lib/cloud/session.tsx`);
   - saving a Stress-test run bumps the version;
   - a legacy file with a blank company name opens as the demo only when its content is the demo's.
8. **Migration**:
   - a saved demo on the current schema gets the registers, the new role, CDEs and rules, and live k3/k5 when their names are unchanged (`withDemoAdditions`);
   - own models get nothing new.
9. **Tests**: `overnight-r2.test.ts` and `overnight-r2-ui.test.tsx`; 333 in total.

### Overnight round 1: data quality levels, business vs technical rules, completed example (4 December, 00:30 CET)
1. **Levels per rule and per CDE**: each quality rule has a target, an acceptable level and a minimum (default 99 / 97.5 / 95). Green at or above acceptable ("On target" at or above target), amber below acceptable, red below the minimum. A CDE link can carry its own target and acceptable level; its minimum is the existing tolerance. Engine: `bandStatus`, `linkBands`, `bandSummary` in `engine/dq.ts`.
2. **Business vs technical rules**: `DQRule.kind`. Business rules are in business language with a business owner. Technical rules name the business rule they implement, the system, the field, the expression and a technical owner. The business result is the weakest technical result (`rollup`, `effectivePassRate`); breaches, the scorecard and the report use it.
3. **Migration**: `normalizeDqRules` (called from `upgradeModel`) turns saved rules into business rules with levels derived from their minimum and the first CDE's owner; a saved demo also gets the demo's technical rules, an own model never does.
4. **Halvard demo**: 14 business rules and 10 technical rules (ERP, CRM, pipelines, warehouse); figures and breaches unchanged; Net Revenue has its own levels.
5. **Where it shows**: new rule library (`components/gov/DqRules.tsx`, Business / Technical views), quality scorecard, issue panel, report section 4 "Data quality", blueprint section 7, export mapping (separate rows), Review checks for gaps in the split, mission guides and glossary. ISO 8000-8 is cited for stating the scale and for syntactic / semantic / pragmatic quality.
6. **Load a fully completed example**: a button on Start here loads "Nordvik Components" (`domain/examples/nordvik.ts`, loaded on demand), with every section filled in and all rules green.
7. **Fixes from an external code review**: an escalation in Stress-test no longer shortens the work; deleting a rule removes it from DQ issues and unlinks its technical rules; collision-free rule ids; the quick diagnostic copy says three situations.
8. **Tests**: `overnight-r1-dq.test.ts`, `overnight-r1-review.test.ts`.

### Baseline 4 December: end-to-end walk findings (4 December, 00:30 CET)
This snapshot is the frozen "before" point for the overnight improvement rounds (branch `baseline-2026-12-04`).
1. **Fresh own model**: an own model counts as fresh until a person, data or a system is added (`engine/fresh.ts`, `isFreshOwnModel`). Once it is no longer empty, Start here shows a "started" text (`ownStartedPurpose` in `guide.ts`).
2. **Report**: the report no longer claims evidence reviews when nothing has been delivered.
3. **Tests**: `e2e-findings.test.ts`.

### Review round 4: first-time buyer path, meta and accessibility (3 December, night)
1. **Quick diagnostic result**: overall maturity now averages only the missions that have questions in play (`assessedMissionIds` in `maturity.ts`). Three "Emerging" answers give 2 / 5, not 1 / 5. The results page, Start here and the report say "n of 6 missions assessed". The full demo is unchanged (2.2).
2. **Quick diagnostic flow**: a "Next situation" button after each answer. The /try title matches its heading.
3. **First impression**:
   - Start here opens with what the product does.
   - The home title and description state the value.
   - `og:url`, `og:site_name` and `theme-color` are added.
   - No `summary_large_image` card without an image.
4. **Accessibility**:
   - Darker `--destructive` and `--success` tokens give at least 4.5:1 on tinted badges.
   - Skip link on public pages.
   - Labelled selects on Quality.
   - Glossary terms keep the case of uppercase labels.
   - axe-core: 0 violations on 16 pages.
5. **Wording**: the remaining "simulation" labels now say Stress-test.
6. **Tried and reverted**: loading the web font after first paint. Lighthouse mobile got slower because first paint already waits for the client bundle.
7. **Still open**:
   - React #418 on unknown URLs.
   - Mobile Lighthouse around 75: client-only first paint and a 124 KB gzip model chunk on public pages.
   - No social share image (needs a PNG).
   - No named owner or contact on About.
8. **Tests**: 277 in total (14 new in `review-round4.test.ts`).

### Review round 3: content quality and wording (3 December, night)
1. **Steering committee report on phones**: the tables become stacked cards. Tablets, desktops and print keep the real tables.
2. **Diagnostic**: with "All missions" selected, the questions are grouped by mission, with "n of m answered" on each group. On phones the groups collapse, and the group with the current question opens by itself.
3. **NIS2 reference**:
   - names essential and important entities, and the Annex II examples (manufacturing, distribution of chemicals and food);
   - cites Article 21 measures;
   - gives the Article 23 reporting steps: early warning within 24 hours, notification within 72 hours, final report within one month.

   The Systems help now says NIS2 applies to organisations, not single systems.
4. **AI Act**: the model-monitoring practice cites Articles 10 and 26 (deployer monitoring, high-risk systems) instead of "monitoring duties".
5. **Stress-test outcomes**: a run that closes after its deadline is labelled "Resolved late", and one before it "Resolved on time" (`outcomeLabel`, `outcomeVariant` in `simulation.ts`). Before this, every Resolved demo run was in fact late but showed a neutral badge. On an empty model, events name the process instead of a dash. In your own model, a note explains that the scenarios use example data.
6. **Demo consistency**:
   - Period-End Date belongs to Finance;
   - a closed stock-count issue is no longer owned by Sales;
   - ownership stays at 22 of 25 (88%).
7. **Wording**:
   - KPI renamed to "% mission outputs approved" (saved models with the old default name are renamed; edited names are kept);
   - Blueprint section "Governance output register";
   - page names match the menu (Stress-test, Review, Blueprint);
   - in your own model, Start here no longer says you are in the demo.
8. **Still open**: React #418 on an unknown URL (see round 2).
9. **Tests**: 263 in total (16 new in `review-round3.test.ts`).

### Review round 2: less to read on the busiest pages (3 December, night)
1. **Start here** shows only the top: biggest gap, five figures, Needs attention, the three steps and the checklist. Mission coverage, weaknesses, measures, stress-test runs and AI data rules sit behind "Show the full dashboard" (page height on a phone roughly halved).
2. **Review** lists five weaknesses per severity with "Show all"; the category filters are real buttons (`aria-pressed`). Per-row buttons are secondary ("Open" and "Apply fix"), so "Apply all simple fixes" is the one primary action.
3. **Blueprint** opens the first section; the rest open on demand or with "Open all sections". Printing still includes every section. Print / PDF is the primary button.
4. **Roadmap** shows six items per phase with "Show all"; printing includes everything.
5. **Steering committee report**: the 90-day list shows two actions per period (`previewByPeriod`) with "Show all"; the company name is a sub-heading, so the page has one `h1`.
6. **Phones**: "Try the demo" sits next to the logo instead of alone on a second row; the way back from `/try` looks like a link.
7. **Still open**: an unknown URL logs React #418 on the static host. The prerendered shell contains TanStack's scroll-restoration script, which the client 404 tree does not render. Not fixed tonight; it needs a router-level change or a prerendered 404 page.
8. **Tests**: 247 in total (9 new in `review-round2.test.ts`).

### Sign-in code and review round 1 (3 December, late evening)
1. **6-digit sign-in code** — the sign-in email now carries a code as well as the link. After "Email me a sign-in link", the page offers a code field, so people who open the email on another device or in a phone mail app can still sign in (`src/lib/cloud/email-otp.ts`; tries the `email`, `signup` and `magiclink` code types in turn). A type-only follow-up keeps `tsc` green under `exactOptionalPropertyTypes`.
2. **EU AI Act dates** — the reference card, primer and glossary now give the dates as amended by Regulation (EU) 2026/1744 (Digital Omnibus on AI, in force 27 July 2026): transparency duties and enforcement since 2 August 2026, high-risk duties from 2 December 2027 (Annex III) and 2 August 2028 (AI in regulated products).
3. **Phones** — Controls & KPIs workflow steps and the steering committee report tables scroll inside their box instead of widening the whole page (was 1,226 px and ~540 px on a 390 px screen). Print is unchanged.
4. **Wording and structure** — sign-in copy no longer mentions an account button that is not shown; the public header links About instead of a second demo link; browser titles match the sidebar (Stress-test, Review, Blueprint, Quality); the Blueprint page has one `h1`; the certified switch in the critical data elements table has an accessible name.
5. **Tests** — 238 in total (8 new in `round1.test.ts`, plus `email-otp.test.ts`).

### Evidence review, report, model file and About page (3 December)
1. **Evidence review** — a practice marked Done (or an output marked Approved) with every point ticked and all evidence linked now shows **Awaiting review**. A reviewer, who must be a named person other than the item's owner role and not the same person, approves it or sends it back with a short note (5–200 characters). Coverage counts an item as fully done only after approval; awaiting items count as in progress (outputs as drafts). Changing evidence after approval sends the item back to review. Missions shows an "Awaiting review" queue; Start here shows a "Needs attention" line with counts of items awaiting review, sent back, or marked done without evidence. Only role ids, a date and the note are stored (`ItemDelivery.review`).
2. **Migration** — `upgradeModel` keeps review records well-formed and sorts out items saved before review existed: Done without full evidence stays "Done – evidence missing"; with full evidence it becomes Awaiting review. In the Halvard demo, items the demo itself shows as delivered keep an approval, except two left in the queue to show the flow.
3. **Steering committee report** (`/report`, sidebar → Plan → Report, and the ⋯ menu) — company, maturity and coverage summary, mission table, top gaps, owners and vacancies, open data quality issues, AI usage rules with EU AI Act risk band and logging, open decisions and the next 90 days. Print CSS plus the browser's Save as PDF; no extra libraries, no runtime AI.
4. **Model as a file** — the ⋯ menu has **Save to file** and **Open from file…** ("Keep a copy or move it to another computer, no account needed"). Opening validates the file (JSON, required collections, 5 MB limit, refuses newer schema majors), unwraps blueprint downloads, and runs `upgradeModel`. Older files without `kind` whose company is not Halvard Group open as own models, so they never receive demo records. Viewers of a shared cloud workspace cannot open a file over it.
5. **About** (`/about`, public) — what it does, who it is for, what is free now, Pro later without prices, and the regulations and standards referenced. Linked from the sidebar, the ⋯ menu and the public footer.
6. **Tests** — 222 in total (16 new in `weakpoints.test.ts`; `delivery`, `knowledge` and `practice` tests now approve items after delivering them).

This snapshot simplifies four dense areas (Start here gap list, organisation-model cards, RACI matrix, catalogue tables) and completes the magic-link sign-in fix. It sits on top of the plain guide and evidence check on every mission item (GO-13), the earlier unlock of every page (Pro is hidden while a flag is off), a cloud-workspace save fix, and the realistic starter roles and calmer interface, the demo-first landing, primers and structured inputs, the 2 December diagnostic on-ramp, earlier Lovable passes, and the earlier reviews.

### Reviewer round on the AI data rules and layout (GO-7)
An outside review of an older snapshot was checked point by point against the current code. Only what was still true was applied. No schema bump.
1. **Sidebar colours** — `--sidebar-primary` and `--sidebar-ring` (light and dark) now use the same teal hue as the main palette.
2. **AI data rules page** — "Gaps to close" descriptions keep a readable minimum width and wrap to a new line on phones instead of squeezing between the badge and the button. The empty state offers "Import a list" next to "Add the first source". The "Last reviewed" field cannot pick a future date and says so instead of "-5 days ago". Linking a catalogue system to a new rule suggests the sensitivity from the system's classification (Restricted becomes Confidential; Personal data is never guessed; an owner is not guessed either).
3. **RACI matrix** — the grid sits in a keyboard-focusable scroll region on narrow screens.
4. **Controls & KPIs** — a mission picker with no mission (and no automatic one) gets a warning border.
5. **Blueprint** — line breaks inside any table cell (for example multi-line conditions on an AI rule) become spaces, so a row never splits.
6. **Export** — "AI data rules" is in the platform mapping and the summary badges.
7. **Already fixed before the review** (no change): the header title no longer wraps; the decision toast already covers Personal data with "Internal AI tools only"; the diagnostic result page already lets people start a model in the browser without signing in.
8. **Tests** — 206 in total (two new: blueprint rows stay on one line; classification-to-sensitivity suggestion).

### Four dense areas made quicker to read (GO-14)
A first-time buyer should understand each area in seconds, with detail one click away. No schema bump, no domain or seed change.
1. **Start here gap list** — "Top weaknesses" is a short list of one-line rows (a severity dot, the gap title, Details, Fix). Impact, the fix text and "Apply fix" open under Details. The "Biggest gap to close" card keeps the single main button.
2. **Organisation-model cards** — each of the four cards shows its name and one plain sentence in full (no cut-off text). "Fits when / Watch out" sits behind "When does this fit?" on each card (always printed on paper). The picked model's implications show three bullets with "Show all".
3. **RACI matrix** — titled "Who does what", with a one-line legend (R does the work, A answers for it, C is consulted, I is told). A banner says how many processes need attention, with a switch to show only those. The Status column shows the specific short reason inline (for example "Multiple A", "No A", "No R", "R is vacant") next to "Why?", which opens a plain-language explanation. Cell clicking is unchanged.
4. **Catalogue tables** — the glossary table has three columns (Term with a one-line definition, Status with a small "Review overdue" flag, Owner). Domain, steward, linked-CDE count and review date moved into the term's side panel; the lifecycle line sits behind "How a term gets approved". The systems table shows System, Layer, Owner and a Check chip (for example "No owner", "Recovery not tested"), with a search box; type, product, classification, NIS2 and the switches open under each row.
5. **Sign-in callback typing** — `src/routes/auth.callback.tsx` now narrows the result before reading `message` (a type error only; sign-in behaviour is unchanged).
6. **Tooling** — `@lovable.dev/vite-tanstack-config` stays at 2.27.2. `tsc`, lint, 206 tests and `build:static` are green.

### Mission items now explain themselves and need evidence (GO-13)
1. **Content** — every checklist item (practice), output, method, measure, policy statement, accountability and capability chip across all six missions has a short guide: a plain definition, 3 to 5 steps, what must exist (deliverables), "done when" points, a typical owner role and optional references. The text is our own, static, and sits in `src/domain/guides/` (one file per mission, tuple rows) with the registry and id helpers in `src/domain/item-guides.ts`. Owner keys map to the starter roles (the model's own role name is shown when it differs). References use only cross-industry sources listed in `frameworks.ts` (GDPR, EU AI Act, NIS2, ISO/IEC 25012, ISO 8000 including parts 8 and 61, ISO/IEC 38505, ISO/IEC 42001). Nothing is organised around a textbook.
2. **Progressive disclosure** — rows stay one line; "How to deliver this" (or the chevron on lists and chips) opens the guide in place. It also works on mobile.
3. **Delivery check** (`src/domain/engine/delivery.ts`) — a checklist item can be Done, and an output Approved, only when every done-when point is ticked and every deliverable has valid evidence: a model record (quality rule, KPI, control, critical data element, term, process, workflow, system, AI data rule, AI dataset, governance body, role, decision right, ethics review), a full web address, or a written note of 15 to 300 characters. Otherwise the status stays In progress / Draft, a toast says what is missing, and the guide opens. Each row shows "Evidence x/y · Points a/b". Un-ticking a point or removing evidence on a Done item moves it back to In progress.
4. **Coverage** — only evidenced items count. A Done item without evidence is scored as In progress, an Approved output without evidence as Draft; this applies to area scores, mission coverage, the roadmap ("Add evidence for ..."), the approved-outputs KPI, the ethics finding and the blueprint.
5. **Saved models** (no schema bump) — `delivery` is a new optional map on the model. `normalizeDelivery` in `src/domain/seed.ts` leaves existing statuses untouched. An own model gets an empty map, so anything it had marked Done shows "Done – evidence missing" with a banner and a "Show them" button instead of disappearing. An older demo save gets the demo evidence for items that already had a status.
6. **Halvard demo** — `src/domain/seed-delivery.ts` fills fictional but realistic evidence: all 17 Done items and 13 Approved outputs are fully evidenced (so demo scores are unchanged); items in progress are partly evidenced (some points ticked, some deliverables linked); items not started have none.
7. **Tests** — 190 in total. New: `item-guides.test.ts` (every catalogue id has a guide, no orphan guides, step and definition quality bars, valid owners and references, no old exam wording) and `delivery.test.ts` (evidence validation, gating, auto-revert, coverage counts only evidence, demo evidence validity, migration and same-object identity). `knowledge.test.ts` and `practice.test.ts` now deliver items fully before marking them done.

### All features unlocked; Pro hidden for now
1. **Feature flag** — `PRO_ENABLED` in `src/lib/cloud/plans.ts` is `false`. `canUse` therefore returns true for every plan and feature (anonymous demo and signed-in free included). `canUseOnPlan(..., true)` keeps the old Free limits so Pro can be switched back on later without rewriting the gates.
2. **UI** — Pro badges, nav locks, paywalls, Upgrade buttons, commercial plan chips (Free/Pro/Team), Start here “part of Pro” copy, and sign-in upgrade wording are hidden while the flag is off. Demo/Local workspace badges remain; they are not a pricing plan. Stripe checkout and the waitlist backend were not changed.
3. **Stress-test (`/simulate`)** — a run plays a pressure situation against the current roles, workflows and decision rights, then scores where the model holds and where it breaks. Results are saved in history and can be opened again. The page states this in one line. The five scenarios already ran end to end on the Halvard demo and on an own model (history saved and reopened); no engine bug was found.
4. **Tests** — 156 in total, including flag tests in `plans.test.ts` (unlocked while the flag is off; dormant limits when it is on).

### First cloud workspace save
A concurrent change on the same tip: creating the first cloud workspace was blocked because `INSERT … RETURNING` applied the SELECT policy before the owner membership trigger ran. The SELECT policy now allows the creator to read their own row immediately, and a failed cloud save shows a short plain-language error. Tests are in `src/lib/cloud/persist-errors.test.ts`.

### Realistic owners and a calmer interface
This snapshot still includes the work below.
1. **Owners** — a new own model (including one started from the three-question check) now begins with typical mid-size roles: Chief Data Officer, Data Governance Lead, Data Owners and Stewards for Sales, Finance, Operations and HR, a Data Custodian (IT system owner), Data Protection Officer, Information Security Lead, AI / Analytics Lead, and a Process Owner. They are editable templates. Vacancy is a deliberate “Mark vacant” state, not the default. Escalation defaults to the CDO. Owner dropdowns are grouped, show the assigned person, and let you add a role or assign a person without leaving the field. The same picker is used on workflows, controls, KPIs, quality rules, the catalogue, systems, issues, AI rules and related forms.
2. **Existing own models** — are not silently rewritten. If a saved own model only has a few roles, Start here, the Operating model and Controls & KPIs offer to add the starter roles. Nothing from the Halvard demo (including people’s names) is injected. You can decline the offer.
3. **Halvard demo** — already has filled owners except the known vacant Supply Chain Data Owner, which stays as a practice gap.
4. **Visual hierarchy** — tabs are underlined, not button-shaped. Each page has one filled primary action; secondary actions are quieter; delete and other destructive actions sit in a ⋯ menu. Workflow step move/remove actions appear on hover in that menu. Red dashed “vacant” cards are replaced by a calm badge and a single “Needs attention” summary. The header keeps Sign in and the workspace switcher; Tour, Export JSON and Reset demo move into a ⋯ menu. The left nav is grouped (Diagnose, Design, Data, Usage, Plan, Help) with a current-page highlight.
5. **Tests** — 151 in total, including `owners.test.ts` and `owner-picker.test.tsx`.

### Demo-first landing, primers, and structured inputs
This snapshot still includes the work below.
1. **Landing** — `/` is no longer a marketing page. A first visit opens the pre-filled Halvard Group demo on Start here. The banner and public header point to an optional “Assess your own company” path (`/try`) of three short situations (owner, data quality, responsible use). The full eighteen-question diagnostic remains on Diagnose.
2. **Page explainers** — each module opens with one or two lines (what it is and what to do). Longer “why it matters”, “what you get”, and official framework links sit behind “Learn more”, with a short “not legal advice” note. First-run tour slides start from “You are in the demo”.
3. **AI data rules** — “What is an AI source?” is always visible. A collapsed “EU AI Act in brief” covers risk bands (prohibited, high-risk, limited/transparency, minimal), provider and deployer, data-governance expectations, AI literacy, and a GDPR link for personal data. Timelines follow the Commission and AI Act Service Desk as of 2 December 2026, including Digital Omnibus date shifts (most Annex III high-risk duties 2 December 2027; Annex I 2 August 2028). Dates can change; this is not legal advice.
4. **Structured inputs and checks** — AI sources use a managed tools list, a purpose, an AI Act risk band and role, and named owners. Save is blocked until the form is complete. Personal data marked Allowed needs written conditions; a high-risk source needs logging and a named owner. Catalogue systems have a type, a personal-data flag and a NIS2 status. Issues have a root-cause kind and date checks. Control frequency, body meeting cadence, adoption channel and cadence, and ethics harm types are selects. Remaining notes fields have length limits. Saved models are upgraded in place (`upgradeModel` / normalisers); there is no schema bump. Own models never receive Halvard demo records.
5. **References (static, official links only)** — GDPR (records of processing / Art. 30) on catalogue and personal-data rules; ISO/IEC 25012:2008 and ISO 8000 on data quality (the eight practice dimensions are mapped, not renamed); ISO/IEC 42001 and the EU AI Act on AI rules and responsible use; ISO/IEC 38505 on design and Start here; NIS2 on systems. No banking content. The product does not claim certification.
6. **Tests** — 143 in total, including `landing.test.tsx`. Framework wording is guarded so excluded terms do not appear in the product copy.
7. **What was not shipped** — AI rules are still not linked to catalogue critical data elements. No Lovable draft was used for this pass (the day’s credits were already spent).

### Diagnostic on-ramp, empty states, and mission pickers
This snapshot still includes the 2 December on-ramp after the free diagnostic, a clearer stress-test empty state, plainer Start here wording, and in-place mission pickers for unlinked measures and controls.

### Visual polish and conditions gap
1. **Look and first impression** — the primary colour is a clearer teal, cards and focus rings are tighter, dialogs fit small screens, and reduced motion is respected. The landing page has a teal eyebrow, full-width mobile buttons, hover on the step and outcome cards, and a slightly emphasised Pro card. Copy is unchanged (Halvard Group; scores from fixed rules, not AI).
2. **Mobile layout** — the public header stacks with larger tap targets. On Start here, the workspace bar and next-step cards stack, and Reset demo / Export JSON become icon-only in the app header on small screens (still named for screen readers). Wide tables sit in a keyboard-focusable scroll region, and the AI data rules Source column stays visible while you scroll sideways.
3. **Conditions gap** — Personal data restricted to “Internal AI tools only” with blank Conditions is now flagged, same as blank anonymisation conditions. The gap title is the generic “Conditions not written down”. Demo examples that already have conditions stay clean. Tests cover the new cases (126 in total).
4. **What was not shipped** — an unrequested `@lovable.dev/vite-tanstack-config` 2.28.0 bump and a leftover `roadmap.md` from the draft were dropped before that snapshot.

### Conditions toast, header, and Start here
1. **Matrix toast** — changing a decision now nudges you to add details whenever the same rule would appear as a conditions or tools gap (including Personal data restricted to Internal AI tools only with blank Conditions), not only for “Allowed if anonymised”. Written conditions, “Not allowed”, and decisions that do not need details do not show the toast.
2. **Header** — the “Governance OS” label in the app header stays on one line; the subtitle truncates on medium-width screens and is hidden on small ones.
3. **Start here** — the button on the biggest-gap card now says “Close this gap” instead of “Go”.
4. **Demo issue dates** — the newest logged data-quality issue is dated today, so the 6-month issue trend always has activity in the current month, including on the 1st of the month.
5. **Tests** — 129 in total at that snapshot. An unrequested `@lovable.dev/vite-tanstack-config` 2.28.0 bump from the later draft was dropped again.

### Diagnostic on-ramp, empty states, and mission pickers
1. **After the free diagnostic** — the results page no longer treats sign-in as the only next step. The primary action is “Start my model from these answers”, which loads the answers, notes and confidence into an own model in this browser (no account) and opens Start here. A secondary action, “Look around the Halvard Group demo first”, keeps the answers so the existing pending-diagnostic card still appears at the top of Start here. Sign in is a quieter option to keep the work safe.
2. **Stress-test** — an empty run history now has a proper empty state (“See where your model breaks”) and a “Pick a scenario” action.
3. **Start here** — the “CDEs with owner” stat is now “Critical data with an owner”, with the glossary term kept.
4. **Unlinked missions** — on Controls & KPIs, measures or controls that are not linked to a mission are listed by name with an in-place mission picker. Existing items are not auto-assigned (new ones still default to Decide).
5. **Tests** — 135 in total, including `first-visit.test.tsx`. An unrequested `@lovable.dev/vite-tanstack-config` 2.28.0 bump from the draft was dropped again.

### Fixed in round 4
1. **Saved-model migration** — an older demo save now gets the coverage measure and review control through `addAiRulesTracking`, so if the original AI lead role or AI-data process was removed, the control is attached to a role and process that still exist. An own save with a missing or null `aiRules` field is normalised to an empty list and never receives demo rules.
2. **Conditions gap** — "Allowed if anonymised" with blank Conditions is now a medium gap ("Anonymisation steps not written down"). The one-click "Require anonymising" fix therefore no longer leaves the rule incomplete.
3. **Review auto-fix** — one-click AI rule fixes (require anonymising, switch logging on, mark reviewed today) are available on the Review page and in "Apply all simple fixes". Gaps that need a person (owner, decision, tools, conditions) still open the rule.
4. **AI data rules page** — a vacant owner role is shown in red, not muted grey. Changing a decision in the matrix that still needs approved tools or conditions shows a toast with an "Edit details" action. "Track it" stays open until both the measure and the review control exist, and offers "Add the review control" when only the measure is present.
5. **Blueprint** — the AI data usage rules table in section 15 now includes Conditions, Logged and Last reviewed.
6. **Import a list of sources** — "Import list" on the AI data rules page accepts one name per line, or a CSV whose first column is the source name (a Source header is skipped). Names already on the list are skipped, and names with commas are kept when pasted as a list.
7. **Default mission** — a new measure starts on the Decide mission, and a new control starts on Decide when there is no process to inherit from. A short note appears when existing measures or controls are still not linked.
8. **Tests** — migration with removed demo role/process, own save with null `aiRules`, the conditions gap, Review auto-fix, and source import.

### New: AI data rules (`/ai-rules`)
A generic module any company can use to decide which of its data AI tools may use. The demo (Halvard Group) shows ten typical sources: shared mailboxes, CRM records, customer files, supplier contracts, orders, product specifications, the public catalogue, warehouse data, employee records and meeting transcripts.
- **Data**: `ModelState.aiRules: AiRule[]` (`types.ts`). Each rule has a source name, an optional link to a catalogue system, an owner role, a sensitivity (Public, Internal, Confidential, Personal data), a permission (Allowed, Allowed if anonymised, Internal AI tools only, Not allowed, or no decision yet), approved AI tools (free text), conditions, whether prompts and outputs are logged, and the last review date.
- **Page**: stat cards, a matrix of sources against the decision (click a dot to change it), a list of gaps with a fix button each, create / edit / delete (delete asks first), an empty state, a "Track it" card that adds a coverage measure and a quarterly review control, an intro box and seven glossary entries, and a tour step.
- **Gaps** (`src/domain/engine/ai-rules.ts`): no owner (or the owner role has nobody in it), no decision, personal data marked Allowed with no anonymisation, review overdue or never done (12 months), no approved tools listed, confidential or personal data without logging, Allowed if anonymised with blank Conditions, and Personal data restricted to Internal AI tools only with blank Conditions. One-click fixes: set Allowed if anonymised, switch logging on, mark reviewed today; the rest open the rule.
- **Wiring**: gaps appear in Review (category "AI data rules") and the blueprint (section 15); live KPI "AI data rules coverage" (`ai_rules_covered`, mission Protect) and a quarterly control; a card on Start here; menu entry; link from Responsible use. Deleting a role that owns a rule is blocked and listed; deleting a system unlinks it from rules.
- **Plan**: grouped with the other design pages (`featureForPath` → `operating-model`). While `PRO_ENABLED` is false, the page is unlocked for every user; the old Free/Pro split remains in `canUseOnPlan` for later.
- **Saved models**: no schema bump. `upgradeModel` adds the demo rules, measure and control to an older demo save (attaching the control to a role and process that still exist), and an empty list to an own workspace, so own data is never mixed with demo records. A model that already has the field is returned unchanged.
- The module records decisions only. Nothing is enforced in any tool and there is no AI at runtime.

### Fixed in round 3
1. **Explicit mission link** — optional `missionId` on `Control` and `Kpi`; `missionForKpi` / `missionForControl` use it first, then the live metric or linked process. Mission pickers in the KPI and control tables and in the "Add a measure" dialog.
2. **Start here above the fold** — a one-line workspace bar (demo or own, Edit names, switch) and a single next-step card ("Biggest gap to close", with the checklist's next step as a small line). Then "How you are doing", then the three-phase summary and checklist, then the rest. The two competing banners and the large demo / own cards are gone.
3. **Lineage** — the selected critical data element is validated against the model, so a delete or workspace switch no longer leaves a stale selection; "used in" is hidden when empty.
4. **Workflow dialog** uses `defaultRoleIds` and disables Create, with a hint, when there are no roles. KPIs can be renamed and deleted; workflows can be deleted (with a confirmation); the Controls tab has an empty state.
5. **Roles and decision rights** have empty states; the role Body picker has "— none —".
6. **Results in a new tab** — `/results/local` falls back to the saved pending diagnostic when the session copy is missing.
7. **Suggested owners in Review** use the default owner and escalation roles first, and still require a person in the role.
8. **Still open from round 2, now done**: Pro tags on an empty own model (links under the empty dashboard), and the favicon (now `public/favicon.svg`, so no binary file is needed).

### Still open
- Linking a system suggests a sensitivity once, when a new rule is created; after that it is chosen by hand and never follows the system.
- Existing manual measures and controls on custom processes stay "Not linked" until a mission is chosen (new ones still default to Decide). They are now listed by name on Controls & KPIs with an in-place mission picker.
- `npm install` on Node 22 (`edgesOut` error) was not reproduced; Bun or Node 24 work.

## Design constraints (please respect these)

- Demo company: **Halvard Group**, manufacturing and distribution only. Do not introduce another industry as the default demo.
- Do not add industry-specific regulatory or supervisory content, or a different default demo industry, in the product copy or seed data. Stay with Halvard Group (manufacturing and distribution).
- Do not organise the product around chapters of a textbook or a mirrored knowledge-area list. The live app is organised around practical outcomes (who decides, can we trust the data, do we know it, can we use it responsibly, can we run the platform, will people adopt it).
- The diagnostic must **not** look like an exam. Questions are workplace situations with behaviour-based answers, optional notes and evidence, and named maturity levels of our own (for example Ad hoc → Leading). There is a short path and a full path, then an impact/effort map, quick wins and a 90-day plan — not a quiz with “correct” answers.
- UI language is English. Enterprise-premium look: dark navy sidebar, light content area, teal/cyan accent, dense but readable, no stock photos, no marketing hero, no emojis.

## Feedback we want

1. **UX clarity** — can a data-governance lead understand and use every screen without a walkthrough?
2. **Onboarding** — is the path from the Halvard demo, and from the optional three-question company check into an own model, clear?
3. **Missing features** — what would you add so the product is more complete and useful in practice?
4. **Code quality** — structure, types, tests, and anything that would make the model easier to extend.

## How to return suggestions

Send a numbered list of concrete changes or patches: file path, the proposed change (a short diff is welcome), and the reason. This snapshot is read-only; the private repository is where changes will be applied after review.
