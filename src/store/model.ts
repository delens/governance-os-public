import { syncLineage } from "@/domain/engine/lineage";
import { appendAudit, diffModels } from "@/domain/engine/audit";
import { closePeriodInPlace } from "@/domain/engine/periods";
import { recallDrillEntry } from "@/domain/engine/traceability";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeStateStorage } from "@/lib/safe-storage";
import { createSeed, upgradeModel } from "@/domain/seed";
import { markDemoCurrent } from "@/lib/demo-freshness";
import { createBlankModel } from "@/domain/engine/from-answers";
import { applyAllAutoFixes, applyAutoFix } from "@/domain/engine/validation";
import { applyFixes } from "@/domain/engine/review-groups";
import type { AutoFix, DQIssue, DQStage, ModelState, RaciValue, SimulationRun } from "@/domain/types";
import { DQ_STAGES } from "@/domain/types";
import { closeBlocker } from "@/domain/engine/dq";
import { newId } from "@/domain/engine/ids";
import { SCENARIOS } from "@/domain/scenarios";

const CYCLE: RaciValue[] = [null, "R", "A", "C", "I"];

interface Store {
  model: ModelState;
  /** Generic immutable edit; bumps the model version. */
  edit: (fn: (m: ModelState) => void) => void;
  setAnswer: (qid: string, v: number) => void;
  setTarget: (domain: string, v: number) => void;
  cycleRaci: (processId: string, roleId: string) => void;
  /** Save a finished stress-test run and return its id. */
  addRun: (run: Omit<SimulationRun, "id" | "date" | "modelVersion">) => string;
  /** Move an issue one stage on; refuses to close it while root cause or remediation are placeholders. Returns false when blocked. */
  advanceIssue: (id: string, note?: string) => boolean;
  /** Move an issue one stage back, e.g. to reopen a closed issue. */
  moveIssueBack: (id: string, note?: string) => void;
  addIssue: (i: DQIssue) => void;
  applyFix: (f: AutoFix) => void;
  applyAllFixes: () => void;
  /** Apply a group of auto-fixes from Review as one change (one version, one log entry). */
  applyFixes: (fs: AutoFix[]) => void;
  resetDemo: () => void;
  /** Replace the working model with an empty one for the person's own company. */
  startOwn: () => void;
  importModel: (m: ModelState) => void;
  /** Store a period snapshot for the next steering report's "since last period". */
  closePeriod: (label: string) => void;
  /** Log a recall drill in the change log as evidence that it was practised. */
  recordRecallDrill: (cdeId: string, lot: string, since: string) => void;
}

export const useGov = create<Store>()(
  persist(
    (set, get) => {
      // Every change goes into the change log: what was added, changed, removed or approved.
      const logged = (before: ModelState, after: ModelState) => { appendAudit(after, diffModels(before, after)); return after; };
      const edit = (fn: (m: ModelState) => void) => {
        const before = get().model;
        const m = structuredClone(before);
        fn(m);
        syncLineage(m);
        m.version += 1;
        set({ model: logged(before, m) });
      };
      return {
        model: createSeed(),
        edit,
        setAnswer: (qid, v) => edit((m) => { m.answers[qid] = v; }),
        setTarget: (d, v) => edit((m) => { m.targets[d] = v; }),
        cycleRaci: (p, r) => edit((m) => {
          const row = (m.raci[p] ??= {});
          row[r] = CYCLE[(CYCLE.indexOf(row[r] ?? null) + 1) % CYCLE.length] ?? null;
        }),
        addRun: (run) => {
          const m = structuredClone(get().model);
          const id = newId("run");
          // The run records the version it tested; saving the run is itself a change.
          const at = new Date().toISOString();
          m.runs.push({ ...run, id, date: at, modelVersion: m.version });
          m.version += 1;
          // Runs are not a list the change log compares, so the run writes its own line.
          appendAudit(m, [{ id: newId("au"), at, version: m.version, kind: "change", area: "Stress-test", action: "added", label: SCENARIOS.find((x) => x.id === run.scenarioId)?.title ?? run.scenarioId, ...(run.result ? { detail: `score ${run.result.score}` } : {}) }]);
          set({ model: m });
          return id;
        },
        advanceIssue: (id, note) => {
          const cur = get().model.dqIssues.find((x) => x.id === id);
          if (!cur || cur.stage === "Closed") return false;
          const next = DQ_STAGES[DQ_STAGES.indexOf(cur.stage) + 1] as DQStage;
          if (next === "Closed" && closeBlocker(cur)) return false;
          edit((m) => {
            const i = m.dqIssues.find((x) => x.id === id)!;
            i.stage = next;
            i.history.push({ at: new Date().toISOString(), stage: next, note: note ?? `Advanced to ${next}` });
          });
          return true;
        },
        moveIssueBack: (id, note) => edit((m) => {
          const i = m.dqIssues.find((x) => x.id === id);
          if (!i || i.stage === "Logged") return;
          const prev = DQ_STAGES[DQ_STAGES.indexOf(i.stage) - 1] as DQStage;
          const reopened = i.stage === "Closed";
          i.stage = prev;
          i.history.push({ at: new Date().toISOString(), stage: prev, note: note ?? (reopened ? `Reopened to ${prev}` : `Moved back to ${prev}`) });
        }),
        addIssue: (i) => edit((m) => { m.dqIssues.unshift(i); }),
        applyFix: (f) => { const before = get().model; const m = applyAutoFix(before, f); set({ model: m === before ? m : logged(before, { ...m }) }); },
        applyFixes: (fs) => { const before = get().model; const m = applyFixes(before, fs); if (m === before) return; set({ model: logged(before, m) }); },
        applyAllFixes: () => { const before = get().model; const m = applyAllAutoFixes(before); if (m === before) return; m.version = before.version + 1; set({ model: logged(before, m) }); },
        closePeriod: (label) => {
          const m = structuredClone(get().model);
          m.version += 1;
          closePeriodInPlace(m, label);
          set({ model: m });
        },
        recordRecallDrill: (cdeId, lot, since) => {
          const m = structuredClone(get().model);
          m.version += 1;
          appendAudit(m, [recallDrillEntry(m, cdeId, lot, since)]);
          set({ model: m });
        },
        resetDemo: () => { markDemoCurrent(); set({ model: createSeed() }); },
        startOwn: () => set({ model: createBlankModel() }),
        importModel: (m) => set({ model: upgradeModel(m) }),
      };
    },
    {
      name: "govos-state-v1",
      skipHydration: true,
      // A full or blocked browser storage must not throw on every edit; the shell shows a toast instead.
      storage: createJSONStorage(() => safeStateStorage),
      partialize: (s) => ({ model: s.model }),
      // Older saved models are upgraded in place so returning users keep their edits.
      merge: (persisted, current) => {
        const p = persisted as { model?: ModelState } | undefined;
        return { ...current, ...(p?.model ? { model: upgradeModel(p.model) } : {}) };
      },
    },
  ),
);

export const useModel = () => useGov((s) => s.model);
/** True when the working model is the person's own, not the Halvard Group demo. */
export const useIsOwn = () => useGov((s) => s.model.kind === "own");
