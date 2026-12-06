import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { missionCoverage } from "@/domain/engine/knowledge";
import { buildReport } from "@/domain/engine/report";
import { buildBlueprint } from "@/domain/engine/blueprint";

describe("evening E12: practice reads 'Not started' until a situation of the mission is answered", () => {
  it("an empty model has no assessed mission", () => {
    expect(missionCoverage(createBlankModel()).every((s) => !s.assessed)).toBe(true);
  });
  it("answering one situation assesses only its mission", () => {
    const m = createBlankModel();
    m.answers["d-owner"] = 2;
    const a = missionCoverage(m).filter((s) => s.assessed).map((s) => s.mission.id);
    expect(a).toEqual(["decide"]);
  });
  it("Halvard has every mission assessed, so its numbers are unchanged", () => {
    const m = createSeed();
    expect(missionCoverage(m).every((s) => s.assessed)).toBe(true);
    expect(buildReport(m).missions.every((x) => x.assessed)).toBe(true);
  });
  it("the report data and the blueprint carry the flag", () => {
    const m = createBlankModel();
    expect(buildReport(m).missions.every((x) => !x.assessed)).toBe(true);
    expect(JSON.stringify(buildBlueprint(m))).toContain("Not started");
  });
});
