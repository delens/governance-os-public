import { describe, expect, it } from "vitest";
import { canUse, canUseOnPlan, featureForPath, parsePlan, PRO_ENABLED, showProUi, type Feature, type PlanId } from "@/lib/cloud/plans";
import { createBlankModel, hasLocalEdits, modelFromAnswers, workspacePayload } from "@/domain/engine/from-answers";
import { createSeed, SCHEMA_VERSION, upgradeModel } from "@/domain/seed";
import { QUICK_IDS } from "@/domain/diagnostic";
import { overallMaturity } from "@/domain/engine/maturity";
import { ninetyDayPlan, whereToStart } from "@/domain/engine/ninety-day-plan";

describe("plan gating", () => {
  const free: PlanId = "free";
  const pro: PlanId = "pro";
  const demo: PlanId = "demo";

  it("unlocks every feature for every plan while PRO_ENABLED is off, and hides Pro UI", () => {
    const features: Feature[] = ["quick-diagnostic", "overview", "full-diagnostic", "operating-model", "stress-test", "roadmap", "blueprint-export"];
    expect(PRO_ENABLED).toBe(false);
    expect(showProUi()).toBe(false);
    for (const plan of [demo, free, pro] as const) {
      for (const f of features) expect(canUse(plan, f), `${plan}:${f}`).toBe(true);
    }
  });

  it("keeps the old plan limits ready for when Pro is switched back on", () => {
    const features: Feature[] = ["quick-diagnostic", "overview", "full-diagnostic", "operating-model", "stress-test", "roadmap", "blueprint-export"];
    for (const f of features) expect(canUseOnPlan(demo, f, true), f).toBe(true);
    expect(canUseOnPlan(free, "quick-diagnostic", true)).toBe(true);
    expect(canUseOnPlan(free, "overview", true)).toBe(true);
    expect(canUseOnPlan(free, "full-diagnostic", true)).toBe(false);
    expect(canUseOnPlan(free, "operating-model", true)).toBe(false);
    expect(canUseOnPlan(free, "stress-test", true)).toBe(false);
    expect(canUseOnPlan(free, "roadmap", true)).toBe(false);
    expect(canUseOnPlan(free, "blueprint-export", true)).toBe(false);
    for (const f of features) expect(canUseOnPlan(pro, f, true), f).toBe(true);
    expect(showProUi(true)).toBe(true);
  });

  it("maps app routes to the features that unlock them", () => {
    expect(featureForPath("/overview")).toBe("overview");
    expect(featureForPath("/assess")).toBe("quick-diagnostic");
    expect(featureForPath("/design")).toBe("operating-model");
    expect(featureForPath("/simulate")).toBe("stress-test");
    expect(featureForPath("/roadmap")).toBe("roadmap");
    expect(featureForPath("/implement")).toBe("blueprint-export");
    expect(featureForPath("/try")).toBeNull();
  });

  it("treats unknown plan strings as free", () => {
    expect(parsePlan("enterprise")).toBe("free");
    expect(parsePlan("pro")).toBe("pro");
  });
});

describe("persistence mapping", () => {
  it("round-trips a model through workspace jsonb via upgrade", () => {
    const seed = createSeed();
    seed.answers["d-dispute"] = 5;
    seed.version = 3;
    const payload = workspacePayload(seed);
    expect(payload.schema_version).toBe(SCHEMA_VERSION);
    const back = upgradeModel(payload.model);
    expect(back.answers["d-dispute"]).toBe(5);
    expect(back.schemaVersion).toBe(SCHEMA_VERSION);
    expect(hasLocalEdits(seed)).toBe(true);
    expect(hasLocalEdits(createSeed())).toBe(false);
  });

  it("builds a scoring model from public diagnostic answers without copying demo edits", () => {
    const answers = Object.fromEntries(QUICK_IDS.map((id, i) => [id, (i % 5) + 1]));
    const m = modelFromAnswers(answers, { mode: "quick" });
    expect(m.diagnosticMode).toBe("quick");
    expect(Object.keys(m.answers).sort()).toEqual(QUICK_IDS.slice().sort());
    expect(m.version).toBe(1);
  });
});

describe("diagnostic scoring from public answers", () => {
  it("scores a complete quick diagnostic and produces a start list and 90-day plan", () => {
    const answers = Object.fromEntries(QUICK_IDS.map((id) => [id, 2]));
    const m = modelFromAnswers(answers, { mode: "quick" });
    expect(overallMaturity(m)).toBeGreaterThan(0);
    expect(whereToStart(m).length).toBeGreaterThan(0);
    expect(ninetyDayPlan(m).length).toBeGreaterThan(0);
  });
});

describe("blank workspace", () => {
  it("is a valid empty model, not the Halvard seed", () => {
    const blank = createBlankModel();
    const seed = createSeed();
    expect(blank.schemaVersion).toBe(SCHEMA_VERSION);
    expect(blank.cdes).toHaveLength(0);
    expect(blank.dqIssues).toHaveLength(0);
    expect(blank.roles.every((r) => r.holder == null)).toBe(true);
    expect(Object.keys(blank.answers)).toHaveLength(0);
    expect(seed.cdes.length).toBeGreaterThan(0);
    expect(hasLocalEdits(blank)).toBe(false);
  });
});
