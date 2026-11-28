import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createSeed, upgradeModel } from "@/domain/seed";
import { applyAllAutoFixes, applyAutoFix } from "@/domain/engine/validation";
import type { AutoFix, DQIssue, DQStage, ModelState, RaciValue, SimulationRun } from "@/domain/types";
import { DQ_STAGES } from "@/domain/types";

const CYCLE: RaciValue[] = [null, "R", "A", "C", "I"];

interface Store {
  model: ModelState;
  /** Generic immutable edit; bumps the model version. */
  edit: (fn: (m: ModelState) => void) => void;
  setAnswer: (qid: string, v: number) => void;
  setTarget: (domain: string, v: number) => void;
  cycleRaci: (processId: string, roleId: string) => void;
  addRun: (run: Omit<SimulationRun, "id" | "date" | "modelVersion">) => void;
  advanceIssue: (id: string, note?: string) => void;
  addIssue: (i: DQIssue) => void;
  applyFix: (f: AutoFix) => void;
  applyAllFixes: () => void;
  resetDemo: () => void;
  importModel: (m: ModelState) => void;
}

export const useGov = create<Store>()(
  persist(
    (set, get) => {
      const edit = (fn: (m: ModelState) => void) => {
        const m = structuredClone(get().model);
        fn(m);
        m.version += 1;
        set({ model: m });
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
          m.runs.push({ ...run, id: `run-${Date.now()}-${m.runs.length}`, date: new Date().toISOString(), modelVersion: m.version });
          set({ model: m });
        },
        advanceIssue: (id, note) => edit((m) => {
          const i = m.dqIssues.find((x) => x.id === id);
          if (!i || i.stage === "Closed") return;
          const next = DQ_STAGES[DQ_STAGES.indexOf(i.stage) + 1] as DQStage;
          i.stage = next;
          i.history.push({ at: new Date().toISOString(), stage: next, note: note ?? `Advanced to ${next}` });
        }),
        addIssue: (i) => edit((m) => { m.dqIssues.unshift(i); }),
        applyFix: (f) => set({ model: applyAutoFix(get().model, f) }),
        applyAllFixes: () => { const m = applyAllAutoFixes(get().model); if (m === get().model) return; m.version = get().model.version + 1; set({ model: m }); },
        resetDemo: () => set({ model: createSeed() }),
        importModel: (m) => set({ model: upgradeModel(m) }),
      };
    },
    {
      name: "govos-state-v1",
      skipHydration: true,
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
