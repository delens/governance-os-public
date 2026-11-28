# Handover for reviewers

This is a **public, read-only snapshot** of Governance Studio. A private repository remains the source of truth. Please do not treat this copy as the place to merge work. Return feedback as a list of concrete changes or patches (file path, what to change, and why).

The app does **not** call an AI model at runtime. Scores, diagnostics, stress-tests, roadmaps and blueprints are deterministic rules and calculations in the client. AI is not required to run or use the product.

## What this product is

**Governance OS — Governance Operating Model Designer & Simulator.** It helps a Head of Data Governance (or similar lead) design, test and explain an operating model their organisation can actually run.

A signed-out visitor sees a public landing page and can complete a free, short diagnostic (ten workplace situations). After sign-in, people can save workspaces, run the full diagnostic, design the model, stress-test it, build a roadmap and export a blueprint.

The demo organisation is the fictional **Halvard Group**, a manufacturing and distribution company (Enterprise Data Office). Keep it that way.

## Stack

- Language and UI: TypeScript, React 19, Vite 8
- Routing: TanStack Router / TanStack Start
- State: Zustand, with `localStorage` persistence for the local demo (`govos-state-v1`)
- Styling: Tailwind CSS 4, shadcn/ui, lucide icons, recharts
- Hosted accounts (optional): Supabase (magic-link auth, workspaces, row-level security). The committed anon / publishable key is meant to be public; data protection is in the database policies.
- Plans: a Pro waitlist until a test-mode payment link is set (`VITE_STRIPE_PAYMENT_LINK`)
- Tests: Vitest + Testing Library

## How to run

```bash
bun install        # reference package manager (bun.lock is committed)
bun run dev
```

npm also works on Node 24 (`npm install`, `npm run dev`). Then open the URL Vite prints. The public landing page is `/`. The Halvard demo opens at `/overview` after you enter the app.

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
| `src/domain/engine/` | Pure functions: scoring, validation, simulation, coverage, blueprint, 90-day plan |
| `src/store/model.ts` | Zustand store used by the UI |
| `src/routes/` | Pages (landing, diagnostic, overview, design, configure, simulate, validate, export, …) |
| `src/components/gov/` | App shell, public shell, diagnostic report, paywall, workspace switcher |
| `src/lib/cloud/` | Supabase client, session, persistence, plans, waitlist |
| `src/test/` | Unit and routing tests |
| `supabase/` | Migrations and an optional webhook function (reads secrets from runtime env only) |
| `render.yaml` | Static-site build settings |

## Data model

Saved models use schema **`govos/3.0`**. On load, older schemas are upgraded and user edits are kept (`upgradeModel` in `src/domain/seed.ts`). The model includes bodies, roles, processes, RACI, policies, glossary terms, critical data elements, lineage, systems, data-quality rules and issues, controls, assessment answers, scenarios, missions, practice coverage, and related catalogues. The types file states that the model has no dependency on browser storage, so it can move to a hosted or self-hosted backend.

## Key domain files

- `src/domain/types.ts` — interfaces
- `src/domain/seed.ts` — demo seed and schema upgrades
- `src/domain/diagnostic.ts` and `src/domain/engine/diagnostic.ts` — situation-based diagnostic and scoring
- `src/domain/engine/validation.ts` — weakness detection and auto-fixes
- `src/domain/engine/simulation.ts` — stress-test runs
- `src/domain/engine/blueprint.ts` — blueprint document
- `src/domain/engine/knowledge.ts` and `practice.ts` — coverage and practice logic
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
- `src/lib/cloud/providers.test.ts`

90 tests in total at this snapshot.

Please keep them green if you propose code changes.

## Changes since last review

This snapshot answers the second review (8 proposals). Every proposal was checked against the code and adapted, not pasted. The first review's fixes are still in place (blueprint, review deep links, apply-all, stress-test with no workflow, AI dataset panel, diagnostic → workspace, plan cues, company names, role delete, quality-issue guards, tooling).

### Fixed in round 2
1. **Own model upgrade** — `upgradeModel` no longer merges demo records into a model with `kind: "own"`; it keeps everything the person has and fills only missing fields from the empty model. `createBlankModel` now lives in `src/domain/seed.ts` (re-exported from `engine/from-answers.ts`) to avoid a circular import.
2. **Bodies and processes** (Operating model) — add, edit (name, type, reports-to, what it does, members, cadence) and delete governance bodies; delete is blocked while roles sit in the body or other bodies report to it, and the blocking items are listed. Processes can be added, renamed and marked compliance-critical; delete is blocked while workflows, controls or built-in stress-test scenarios use the process (so built-in processes can be renamed, not deleted), and deleting drops its RACI row. (`src/domain/engine/structure.ts`, `src/routes/design.tsx`)
3. **Systems and lineage hops** (Catalogue) — add, edit and delete systems, with an empty state; a system with lineage hops cannot be deleted and the hops are listed. Hops can be added per critical data element (from, to, mode; an existing hop between the same systems is reused) and removed; an empty hop is dropped. (`src/domain/engine/estate.ts`, `src/routes/catalog.tsx`)
4. **Stress-test history** — every past run opens a replay (timeline, decisions taken, bottlenecks, weaknesses). The "compared with" figure now uses only the latest earlier run of the same scenario with the same decisions, so "Run all" or other branches no longer act as a stale baseline. (`comparisonBaseline` in `src/domain/engine/simulation.ts`, `src/routes/simulate.tsx`)
5. **Missions ↔ KPIs and controls** — each mission's Measures tab lists the KPIs (by live metric) and controls (by linked process) that relate to it, with links to Controls & KPIs; the KPI and control tables show a Mission column. Copy and README state that these are tracked alongside coverage and do not change the 50/30/20 score. (`src/domain/engine/links.ts`)
6. **Defaults and empty states** — no hard-coded role ids: new steps, controls, decision rights and owners use roles that exist (`defaultRoleIds`), and the buttons are disabled with a hint when there are no roles. Empty states for critical data elements and data-quality rules. Operating model header uses the company name.
7. **Start here** — the secondary links (Review, all measures, Stress-test, Missions) show a "Pro" tag for signed-in Free users; an empty KPI card explains how to add measures.
8. **Company names** fold into a one-line summary with "Edit names" once a name is set (or in the demo), so the next step and dashboard sit higher on the page.

### Still open
- **Workflows, KPIs and controls** cannot yet be linked to a mission explicitly; the mission link is derived (live metric or linked process), so manual KPIs and controls on custom processes show "—".
- **Biggest gap** is still below the fold on a 900px-high screen in the demo: the company chooser and checklist sit above it.
- On the Free plan with an empty own model, Start here shows the "Your dashboard fills in after the diagnostic" state, so the new Pro tags only appear once there is data.
- `favicon.ico` is not in this snapshot (binary file; the snapshot tool only copies text).
- `npm install` on Node 22 (`edgesOut` error) was not reproduced; Bun or Node 24 work.

## Design constraints (please respect these)

- Demo company: **Halvard Group**, manufacturing and distribution only. Do not introduce another industry as the default demo.
- Do not add industry-specific regulatory or supervisory content, or a different default demo industry, in the product copy or seed data. Stay with Halvard Group (manufacturing and distribution).
- Do not organise the product around chapters of a textbook or a mirrored knowledge-area list. The live app is organised around practical outcomes (who decides, can we trust the data, do we know it, can we use it responsibly, can we run the platform, will people adopt it).
- The diagnostic must **not** look like an exam. Questions are workplace situations with behaviour-based answers, optional notes and evidence, and named maturity levels of our own (for example Ad hoc → Leading). There is a short path and a full path, then an impact/effort map, quick wins and a 90-day plan — not a quiz with “correct” answers.
- UI language is English. Enterprise-premium look: dark navy sidebar, light content area, teal/cyan accent, dense but readable, no stock photos, no marketing hero, no emojis.

## Feedback we want

1. **UX clarity** — can a data-governance lead understand and use every screen without a walkthrough?
2. **Onboarding** — is the path from the public landing page and the short diagnostic into the full model clear?
3. **Missing features** — what would you add so the product is more complete and useful in practice?
4. **Code quality** — structure, types, tests, and anything that would make the model easier to extend.

## How to return suggestions

Send a numbered list of concrete changes or patches: file path, the proposed change (a short diff is welcome), and the reason. This snapshot is read-only; the private repository is where changes will be applied after review.
