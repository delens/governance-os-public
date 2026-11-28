import { describe, expect, it } from "vitest";
import { buildBlueprint, blueprintMarkdown } from "@/domain/engine/blueprint";
import { defaultChoices, simulate } from "@/domain/engine/simulation";
import { createBlankModel } from "@/domain/engine/from-answers";
import { findWeaknesses } from "@/domain/engine/validation";
import { createSeed } from "@/domain/seed";
import { SCENARIOS } from "@/domain/scenarios";

describe("blueprint", () => {
  it("numbers its sections 1..n without gaps", () => {
    const bp = buildBlueprint(createSeed());
    const nums = bp.sections.map((s) => Number(s.title.split(".")[0]));
    expect(nums).toEqual(nums.map((_, i) => i + 1));
  });

  it("has no stale empty assessment level and states the current coverage mix", () => {
    const md = blueprintMarkdown(buildBlueprint(createSeed()));
    expect(md).not.toContain("— / 5");
    expect(md).toContain("practice (50%)");
    expect(md).toContain("practice progress (20%)");
  });
});

describe("simulation on a blank model", () => {
  it("does not auto-resolve when the process has no workflow", () => {
    const sc = SCENARIOS[0]!;
    const r = simulate(createBlankModel(), sc, defaultChoices(sc));
    expect(r.outcome).toBe("Unresolved");
    expect(r.weaknesses.some((w) => w.category === "Workflow" && w.severity === "critical" && w.link.to === "/configure")).toBe(true);
  });
});

describe("validation deep links", () => {
  it("sends lineage findings to the lineage tab and AI findings to Responsible use", () => {
    const ws = findWeaknesses(createSeed());
    for (const w of ws.filter((x) => x.category === "Lineage" && x.title.startsWith("Low lineage"))) expect(w.link).toEqual({ to: "/catalog", tab: "lineage" });
    for (const w of ws.filter((x) => x.category === "AI data")) expect(w.link.to).toBe("/protect");
  });

  it("flags AI datasets without any approved ethics review", () => {
    const m = createSeed();
    m.ethicsReviews = (m.ethicsReviews ?? []).map((r) => ({ ...r, status: "Draft" as const }));
    expect(m.aiDatasets.length).toBeGreaterThan(0);
    expect(findWeaknesses(m).some((w) => w.title.startsWith("AI datasets are in use without an approved ethics review"))).toBe(true);
  });
});
