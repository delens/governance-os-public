import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { derivedMissionForControl, derivedMissionForKpi, controlsForMission, kpisForMission, missionForControl, missionForKpi } from "@/domain/engine/links";
import { findWeaknesses } from "@/domain/engine/validation";
import { readPendingDiagnostic, savePendingDiagnostic } from "@/lib/pending-diagnostic";

describe("round 3: explicit mission links", () => {
  it("lets an explicit mission win over the live metric or the linked process", () => {
    const m = createSeed();
    const live = m.kpis.find((k) => k.metric === "cde_owned")!;
    expect(missionForKpi(live)?.id).toBe("decide");
    live.missionId = "trust";
    expect(missionForKpi(live)?.id).toBe("trust");
    expect(derivedMissionForKpi(live)?.id).toBe("decide");
    expect(kpisForMission(m, "trust").some((k) => k.id === live.id)).toBe(true);
    expect(kpisForMission(m, "decide").some((k) => k.id === live.id)).toBe(false);
    const c = m.controls[0]!;
    c.missionId = "stick";
    expect(missionForControl(c)?.id).toBe("stick");
    expect(derivedMissionForControl(c)?.id).not.toBe("stick");
    expect(controlsForMission(m, "stick").some((x) => x.id === c.id)).toBe(true);
  });
  it("links a manual KPI that has no live metric, and ignores an unknown mission id", () => {
    const m = createSeed();
    m.kpis.push({ id: "k-manual", name: "Stewards trained this quarter", formula: "Count of stewards who completed training", target: 10, current: 4, unit: "people", direction: "higher", history: [] });
    const manual = m.kpis.find((k) => !k.metric)!;
    expect(missionForKpi(manual)).toBeUndefined();
    manual.missionId = "know";
    expect(missionForKpi(manual)?.id).toBe("know");
    manual.missionId = "nope";
    expect(missionForKpi(manual)).toBeUndefined();
  });
});

describe("round 3: suggested owners", () => {
  it("never suggests a role without a person, and survives an empty or vacant role list", () => {
    const m = createBlankModel();
    expect(() => findWeaknesses(m)).not.toThrow();
    const seed = createSeed();
    seed.roles = seed.roles.filter((r) => r.id !== "r-hodg");
    const ws = findWeaknesses(seed);
    for (const w of ws) if (w.autoFix?.kind === "assignCdeOwner") expect(seed.roles.find((r) => r.id === (w.autoFix as { roleId: string }).roleId)?.holder).toBeTruthy();
  });
});

describe("round 3: diagnostic result in a new tab", () => {
  it("is readable from the saved copy when the session copy is missing", () => {
    sessionStorage.clear();
    savePendingDiagnostic({ answers: { "d-dispute": 3 }, notes: {}, confidence: {} });
    expect(readPendingDiagnostic()?.answers["d-dispute"]).toBe(3);
    localStorage.clear();
  });
});
