import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildBlueprint } from "@/domain/engine/blueprint";
import { readFileSync } from "node:fs";

describe("review C N1: the blueprint does not score an empty model", () => {
  it("a blank model says not assessed and not scored, not 1/5 and 98/100", () => {
    const md = buildBlueprint({ ...createBlankModel(), kind: "own" }).sections[0]!.md;
    expect(md).not.toMatch(/\/ 5\*\*|\/ 100\*\*/);
    expect(md).toContain("has not been assessed yet");
    expect(md).toContain("no model health score yet");
  });
  it("Halvard keeps its maturity and 39 / 100", () => {
    const md = buildBlueprint(createSeed()).sections[0]!.md;
    expect(md).toMatch(/overall maturity of \*\*[\d.]+ \/ 5\*\*/);
    expect(md).toContain("**39 / 100**");
  });
  it("the printed cover says not assessed yet before any answer", () => {
    expect(readFileSync("src/routes/implement.tsx", "utf8")).toContain('"not assessed yet"');
  });
});

describe("review C N4, N5: coverage and health figures on an empty model", () => {
  it("an untouched model has 0% mission coverage, not 10% from the default level", async () => {
    const { missionCoverage } = await import("@/domain/engine/knowledge");
    expect(missionCoverage({ ...createBlankModel(), kind: "own" }).map((c) => c.coverage)).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("Overview shows a dash before any answer, and Review shows health out of 100", () => {
    expect(readFileSync("src/routes/overview.tsx", "utf8")).toContain('value={anyAnswered ? `${avgCoverage}%` : "—"}');
    expect(readFileSync("src/routes/validate.tsx", "utf8")).toMatch(/\{health\}<span[^>]*>\/100<\/span>/);
  });
});
