import type { JourneyPhase } from "../guide";
import type { ModelState } from "../types";
import { getRole } from "./helpers";
import { questionsInPlay } from "./maturity";

export interface JourneyStep {
  id: string;
  phase: JourneyPhase;
  title: string;
  /** What this step produces. */
  makes: string;
  to: "/assess" | "/design" | "/configure" | "/catalog" | "/simulate" | "/roadmap";
  cta: string;
  done: boolean;
  /** Where the person is on this step, in plain words. */
  status: string;
}

export interface Journey {
  steps: JourneyStep[];
  doneCount: number;
  percent: number;
  next: JourneyStep | undefined;
}

/** Progress through the guided path, worked out from the model plus pages already opened. Pure and offline. */
export function computeJourney(m: ModelState, visited: readonly string[] = []): Journey {
  const qs = questionsInPlay(m);
  const answered = qs.filter((q) => m.answers[q.id] != null).length;
  const owned = m.processes.filter((p) => {
    const row = m.raci[p.id] ?? {};
    return Object.entries(row).some(([roleId, v]) => v === "A" && Boolean(getRole(m, roleId)?.holder));
  }).length;
  const seenPlan = visited.includes("/roadmap") && visited.includes("/implement");

  const steps: JourneyStep[] = [
    {
      id: "diagnose", phase: "diagnose", title: "Answer the diagnostic",
      makes: "Where you stand today and a short list of where to start",
      to: "/assess", cta: answered === 0 ? "Start" : "Continue",
      done: qs.length > 0 && answered === qs.length,
      status: `${answered} of ${qs.length} situations answered`,
    },
    {
      id: "owners", phase: "design", title: "Name owners for each process",
      makes: "A named accountable person for every governance process",
      to: "/design", cta: "Open",
      done: m.processes.length > 0 && owned === m.processes.length,
      status: `${owned} of ${m.processes.length} processes have a named accountable person`,
    },
    {
      id: "controls", phase: "design", title: "Set up routines and measures",
      makes: "Workflows with deadlines, and the numbers you will track",
      to: "/configure", cta: "Open",
      done: m.workflows.length > 0 && m.kpis.length > 0,
      status: `${m.workflows.length} workflow${m.workflows.length === 1 ? "" : "s"}, ${m.kpis.length} measure${m.kpis.length === 1 ? "" : "s"}`,
    },
    {
      id: "data", phase: "design", title: "List your critical data and terms",
      makes: "An agreed meaning and owner for the data you cannot run without",
      to: "/catalog", cta: "Open",
      done: m.cdes.length > 0 && m.terms.length > 0,
      status: `${m.cdes.length} critical data element${m.cdes.length === 1 ? "" : "s"}, ${m.terms.length} term${m.terms.length === 1 ? "" : "s"}`,
    },
    {
      id: "stress", phase: "plan", title: "Stress-test the model",
      makes: "A score and the exact gaps that show up under pressure",
      to: "/simulate", cta: "Run a scenario",
      done: m.runs.length > 0,
      status: m.runs.length ? `${m.runs.length} scenario${m.runs.length > 1 ? "s" : ""} run` : "No scenario run yet",
    },
    {
      id: "plan", phase: "plan", title: "Read your plan and blueprint",
      makes: "A phased roadmap and a document you can circulate",
      to: "/roadmap", cta: "Open the roadmap",
      done: seenPlan,
      status: seenPlan ? "Roadmap and blueprint opened" : "Not opened yet",
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, doneCount, percent: Math.round((doneCount / steps.length) * 100), next: steps.find((s) => !s.done) };
}
