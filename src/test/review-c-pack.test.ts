import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { buildReport } from "@/domain/engine/report";
import { packDecisions, regulatoryRisk } from "@/domain/engine/pack";
import { teamView } from "@/domain/engine/team-view";
import { kpiCurrent, kpiRag } from "@/domain/engine/metrics";

const light = (m: ReturnType<typeof createSeed>, area: string) => regulatoryRisk(m).find((r) => r.area === area);

describe("review C N3: the completed example is green throughout", () => {
  it("every Nordvik KPI and every risk row is green", () => {
    const m = buildNordvik(createBlankModel());
    expect(m.kpis.map((k) => [k.id, kpiRag(m, k)]).filter(([, r]) => r !== "green")).toEqual([]);
    expect(regulatoryRisk(m).filter((r) => r.light !== "green")).toEqual([]);
  });
  it("reaches green by the original targets, not by lowering them", () => {
    const m = buildNordvik(createBlankModel());
    const cert = m.kpis.find((k) => k.id === "k-cert")!;
    const terms = m.kpis.find((k) => k.id === "k-terms")!;
    expect(cert.target).toBeGreaterThanOrEqual(90);
    expect(kpiCurrent(m, cert)).toBeGreaterThanOrEqual(90);
    expect(m.cdes.filter((c) => c.certified).length).toBe(m.cdes.length);
    expect(terms.target).toBeGreaterThanOrEqual(12);
    expect(kpiCurrent(m, terms)).toBeGreaterThanOrEqual(12);
    expect(m.terms.filter((t) => t.status === "Approved").length).toBe(m.terms.length);
    const files = m.systems.find((s) => s.id === "s-files")!;
    expect(files.nis2Status).toBe("may-be-in-scope");
    expect(files.recoveryTested).toBe(true);
  });
});

describe("review C D3, D5: NIS2 and retention rows", () => {
  it("a system possibly in NIS2 scope with no tested recovery is red; not assessed stays amber", () => {
    const m = createSeed();
    // Halvard is red since review D (its plant system's restore test is 14 months old); fix that first to see amber.
    m.systems.find((s) => s.id === "s-mes")!.lastRestoreTest = new Date().toISOString().slice(0, 10);
    expect(light(m, "Resilience (NIS2)")!.light).toBe("amber");
    m.systems.find((s) => s.nis2Status === "may-be-in-scope")!.recoveryTested = false;
    expect(light(m, "Resilience (NIS2)")!.light).toBe("red");
  });
  it("Halvard has assessed most systems for NIS2: 6 of 15 still open", () => {
    expect(light(createSeed(), "Resilience (NIS2)")!.what).toContain("6 systems not assessed.");
  });
  it("the retention row is always there: amber, green or nothing to check yet", () => {
    expect(light(createSeed(), "Retention")!.light).toBe("amber");
    expect(light(buildNordvik(createBlankModel()), "Retention")!.light).toBe("green");
    expect(light({ ...createBlankModel(), kind: "own" }, "Retention")!.light).toBe("none");
  });
});

describe("review C U2: what the committee decides first", () => {
  it("an expired high-risk exception and a failed control come before sign-offs", () => {
    const m = createSeed();
    const ds = packDecisions(m, buildReport(m), teamView(m));
    expect(ds[0]!.what).toMatch(/^Renew or close the exception/);
    expect(ds[1]!.what).toMatch(/^Agree a fix for the control/);
    const firstSignOff = ds.findIndex((d) => d.what.startsWith("Sign off"));
    expect(firstSignOff).toBeGreaterThan(1);
  });
});
