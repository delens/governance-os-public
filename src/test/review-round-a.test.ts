import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { createBlankModel } from "../domain/engine/from-answers";
import { buildNordvikExample } from "../domain/examples/nordvik-trace";
import { toleranceFindings } from "../domain/engine/dq";
import { flowLineage } from "../domain/engine/lineage";
import { kpiCurrent, kpiTrend } from "../domain/engine/metrics";
import { findWeaknesses } from "../domain/engine/validation";
import { normalizeAiModel, newAiRule } from "../domain/engine/ai-rules";
import { newId } from "../domain/engine/ids";
import { FRAMEWORKS } from "../domain/frameworks";
import { useGov } from "../store/model";
import { SCENARIOS } from "../domain/scenarios";
import type { ModelState, SimulationRun } from "../domain/types";

const src = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

describe("review round A", () => {
  it("technical rule owner sits in the System · technical owner cell", () => {
    const s = src("components/gov/DqRules.tsx");
    const sys = s.indexOf("aria-label={`System where ${r.name} runs`}");
    const owner = s.indexOf("label={`Technical owner of ${r.name}`}");
    const field = s.indexOf("label={`Field checked by ${r.name}`}");
    expect(sys).toBeGreaterThan(0);
    expect(owner).toBeGreaterThan(sys);
    expect(owner).toBeLessThan(field);
  });

  it("customer and supplier processing records keep the same retention as the schedule", () => {
    const m = createSeed();
    for (const id of ["pa-customers", "pa-suppliers"]) {
      const pa = (m.processingActivities ?? []).find((p) => p.id === id)!;
      expect(JSON.stringify(pa)).toContain("invoices 10 years");
    }
    const acc = (m.retentionRules ?? []).find((r) => r.id === "rr-accounting") as unknown as { months?: number; retentionMonths?: number };
    expect(JSON.stringify(acc)).toContain("120");
  });

  it("NIS2 scope names the size-independent cases of Article 2(2)", () => {
    const t = JSON.stringify(FRAMEWORKS);
    expect(t).toContain("Article 2(2)");
    expect(t).toContain("DNS service providers");
    expect(t).toContain("balance sheet above EUR 10 million");
  });

  it("flags CDE levels that are out of order", () => {
    const m = createSeed();
    const r = m.dqRules.find((x) => x.links.length)!;
    r.links[0] = { ...r.links[0]!, tolerance: 99, acceptable: 95, target: 98 };
    const f = toleranceFindings(m).filter((x) => x.kind === "inverted");
    expect(f.length).toBeGreaterThan(0);
    expect(findWeaknesses(m).some((w) => w.title.startsWith("Levels out of order"))).toBe(true);
  });

  it("lineage is end-to-end only when every source reaches consumption", () => {
    const m = createBlankModel();
    m.systems = [
      { id: "a", name: "A", layer: "Source" }, { id: "b", name: "B", layer: "Source" },
      { id: "w", name: "W", layer: "Integration" }, { id: "r", name: "R", layer: "Consumption" },
    ] as unknown as ModelState["systems"];
    m.flows = [
      { id: "f1", from: "a", to: "w", cdeIds: ["c"], mode: "Automated", controlled: false },
      { id: "f2", from: "w", to: "r", cdeIds: ["c"], mode: "Automated", controlled: false },
      { id: "f3", from: "b", to: "w", cdeIds: ["x"], mode: "Automated", controlled: false },
    ];
    expect(flowLineage(m, "c")!.endToEnd).toBe(true);
    m.flows.push({ id: "f4", from: "b", to: "a", cdeIds: ["c"], mode: "Automated", controlled: false });
    expect(flowLineage(m, "c")!.endToEnd).toBe(true);
    m.systems.push({ id: "z", name: "Z", layer: "Source" } as unknown as ModelState["systems"][number]);
    m.systems.push({ id: "y", name: "Y", layer: "Integration" } as unknown as ModelState["systems"][number]);
    m.flows.push({ id: "f5", from: "z", to: "y", cdeIds: ["c"], mode: "Automated", controlled: false });
    expect(flowLineage(m, "c")!.endToEnd).toBe(false);
  });

  it("sparkline uses closed periods when there are two or more", () => {
    const m = createSeed();
    const k = m.kpis[0]!;
    expect(kpiTrend(m, k).at(-1)).toBe(kpiCurrent(m, k));
    const snap = (at: string, v: number) => ({ id: at, at, label: at, health: 0, kpis: { [k.id]: v }, openIssueIds: [], findings: [] });
    m.periods = [snap("2026-10-31", 11), snap("2026-09-30", 7)] as unknown as NonNullable<ModelState["periods"]>;
    expect(kpiTrend(m, k)).toEqual([7, 11, kpiCurrent(m, k)]);
  });

  it("Nordvik shows the same KPI value in the stored figure and the live one", () => {
    const m = buildNordvikExample(createBlankModel());
    for (const k of m.kpis.filter((x) => x.metric)) {
      expect(k.current).toBe(kpiCurrent(m, k));
      if (k.history.length) expect(k.history.at(-1)).toBe(kpiCurrent(m, k));
    }
  });

  it("Nordvik promise text matches the two items left in review", () => {
    expect(src("components/gov/StartHere.tsx")).toContain("all but two reviewed");
    expect(src("components/gov/StartHere.tsx")).not.toMatch(/everything reviewed/i);
  });

  it("AI rule normalisation keeps stale tool ids for validation to report", () => {
    const m = createSeed();
    const r = { ...newAiRule(), toolIds: ["gone-tool"] };
    m.aiRules = [r];
    const n = normalizeAiModel(m);
    expect(n.aiRules[0]!.toolIds).toEqual(["gone-tool"]);
  });

  it("ids made in the same millisecond never collide", () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId("x")));
    expect(ids.size).toBe(500);
    expect(src("routes/configure.tsx")).not.toMatch(/\$\{Date\.now\(\)\}/);
    expect(src("components/gov/Creators.tsx")).not.toMatch(/\$\{Date\.now\(\)\}/);
  });
});

describe("store actions write to the change log", () => {
  beforeEach(() => useGov.getState().importModel(createSeed()));
  it("saving a stress-test run adds a change-log line with the scenario title", () => {
    const before = useGov.getState().model.auditLog?.length ?? 0;
    const sc = SCENARIOS[0]!;
    useGov.getState().addRun({ scenarioId: sc.id, choices: {}, result: { score: 70 } } as unknown as Omit<SimulationRun, "id" | "date" | "modelVersion">);
    const log = useGov.getState().model.auditLog ?? [];
    expect(log.length).toBe(before + 1);
    expect(log.at(-1)!.label).toBe(sc.title);
    expect(log.at(-1)!.detail).toBe("score 70");
  });
  it("closing a period and logging a recall drill each add one line", () => {
    const n0 = useGov.getState().model.auditLog?.length ?? 0;
    useGov.getState().closePeriod("November 2026");
    const n1 = useGov.getState().model.auditLog?.length ?? 0;
    expect(n1).toBe(n0 + 1);
    const cde = useGov.getState().model.cdes[0]!;
    useGov.getState().recordRecallDrill(cde.id, "L-1", "2026-11-01");
    expect(useGov.getState().model.auditLog?.length).toBe(n1 + 1);
  });
});
