import { describe, expect, it } from "vitest";
import { createBlankModel, modelFromAnswers, modelFromDiagnostic } from "@/domain/engine/from-answers";
import { buildBlueprint } from "@/domain/engine/blueprint";
import { companyLabel, fileSlug, officeLabel } from "@/domain/engine/helpers";
import { ninetyDayPlan, whereToStart } from "@/domain/engine/ninety-day-plan";
import { createSeed } from "@/domain/seed";

describe("diagnostic payload to workspace", () => {
  const payload = {
    answers: { "d-dispute": 2, "d-owner": 1, "d-quality": 3 },
    notes: { "d-owner": "Nobody signs off the customer master" },
    confidence: { "d-owner": "high" as const },
  };

  it("keeps answers, notes, confidence and quick mode, without demo content", () => {
    const m = modelFromDiagnostic(payload);
    expect(m.answers).toEqual(payload.answers);
    expect(m.diagnosticNotes).toEqual(payload.notes);
    expect(m.diagnosticConfidence).toEqual(payload.confidence);
    expect(m.diagnosticMode).toBe("quick");
    expect(m.kind).toBe("own");
    expect(m.terms).toHaveLength(0);
    expect(m.cdes).toHaveLength(0);
    expect(companyLabel(m)).toBe("Your company");
  });

  it("drops answers outside 1-5", () => {
    expect(modelFromAnswers({ "d-owner": 9, "d-quality": 2 }).answers).toEqual({ "d-quality": 2 });
  });

  it("still produces a report from a blank base", () => {
    const m = modelFromDiagnostic(payload);
    expect(whereToStart(m).length).toBeGreaterThan(0);
    expect(Array.isArray(ninetyDayPlan(m))).toBe(true);
  });
});

describe("company and office names", () => {
  it("defaults to the demo names in the seed and neutral labels in a blank model", () => {
    expect(companyLabel(createSeed())).toBe("Halvard Group");
    expect(officeLabel(createSeed())).toBe("Enterprise Data Office");
    expect(companyLabel(createBlankModel())).toBe("Your company");
  });

  it("uses edited names in the blueprint and file names", () => {
    const m = createBlankModel();
    m.orgName = "Acme Foods Ltd";
    m.officeName = "Data Team";
    expect(buildBlueprint(m).subtitle).toContain("Acme Foods Ltd · Data Team");
    expect(fileSlug(m)).toBe("acme-foods-ltd");
  });
});
