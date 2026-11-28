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
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:8080`). The public landing page is `/`. The Halvard demo opens at `/overview` after you enter the app.

Other useful scripts:

```bash
npm test              # Vitest, once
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
- `knowledge.test.ts`
- `plans.test.ts`
- `practice.test.ts`

Please keep them green if you propose code changes.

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
