import { describe, expect, it } from "vitest";
import { createSeed, upgradeModel, QUESTIONS } from "@/domain/seed";
import { MISSIONS } from "@/domain/missions";
import { KNOWLEDGE_AREAS } from "@/domain/knowledge";
import { ORG_MODELS, PRACTICE_ACTIVITIES, PRACTICE_METRICS, PRACTICE_TECHNIQUES, activitiesFor, maturityLevel, practicesForMission } from "@/domain/practice";
import { activityPct, metricCurrent } from "@/domain/engine/practice";
import { approveWithFirstReviewer, deliverFully } from "@/domain/engine/delivery";
import { areaScores } from "@/domain/engine/knowledge";
import { buildBlueprint as bp } from "@/domain/engine/blueprint";
import type { ModelState } from "@/domain/types";

describe("practice catalogue", () => {
  it("every mission has practices, methods and measures", () => {
    expect(MISSIONS).toHaveLength(6);
    for (const m of MISSIONS) {
      expect(practicesForMission(m.id).length, m.id).toBeGreaterThanOrEqual(3);
      expect(PRACTICE_TECHNIQUES.some((t) => KNOWLEDGE_AREAS.find((a) => a.id === t.areaId)?.missionId === m.id), m.id).toBe(true);
      expect(PRACTICE_METRICS.some((x) => KNOWLEDGE_AREAS.find((a) => a.id === x.areaId)?.missionId === m.id), m.id).toBe(true);
    }
    expect(QUESTIONS).toHaveLength(18);
  });
  it("activity ids are unique and seeded, and progress reacts to status", () => {
    const ids = PRACTICE_ACTIVITIES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const m = createSeed();
    for (const a of PRACTICE_ACTIVITIES) expect(m.activityStatus[a.id], a.id).toBeDefined();
    const before = activityPct(m, "ethics");
    const next = structuredClone(m);
    for (const a of activitiesFor("ethics")) { next.activityStatus[a.id] = "done"; deliverFully(next, a.id); approveWithFirstReviewer(next, a.id); }
    expect(activityPct(next, "ethics")).toBe(100);
    expect(activityPct(next, "ethics")).toBeGreaterThan(before);
  });
  it("live metrics are computed and organisation model is one of the four options", () => {
    const m = createSeed();
    expect(ORG_MODELS.map((o) => o.id)).toContain(m.orgModel);
    expect(metricCurrent(m, PRACTICE_METRICS.find((d) => d.id === "governance-m1")!)).toBeGreaterThan(0);
    expect(metricCurrent(m, PRACTICE_METRICS.find((d) => d.id === "change-m2")!)).toBeGreaterThan(0);
    expect(m.commsPlan.length).toBeGreaterThan(0);
    expect(m.ethicsReviews.length).toBeGreaterThan(0);
  });
  it("named maturity levels follow the 1–5 scale", () => {
    expect(maturityLevel(1).name).toBe("Ad hoc");
    expect(maturityLevel(3).name).toBe("Working");
    expect(maturityLevel(5).name).toBe("Leading");
  });
  it("coverage rises when activities are completed", () => {
    const m = createSeed();
    const before = areaScores(m).find((s) => s.area.id === "content")!;
    const up = structuredClone(m);
    for (const a of activitiesFor("content")) up.activityStatus[a.id] = "done";
    expect(areaScores(up).find((s) => s.area.id === "content")!.coverage).toBeGreaterThan(before.coverage);
  });
  it("upgrade from 2.1 keeps edits and adds practice collections", () => {
    const old = createSeed() as unknown as Record<string, unknown>;
    old["schemaVersion"] = "govos/2.1";
    for (const k of ["activityStatus", "commsPlan", "ethicsReviews", "orgModel", "adoption", "areaMetricValues"]) delete old[k];
    (old["roles"] as { id: string; holder: string | null }[])[0]!.holder = "Kept Holder";
    const up = upgradeModel(old as unknown as ModelState);
    expect(up.roles[0]!.holder).toBe("Kept Holder");
    expect(up.orgModel).toBe("federated");
    expect(Object.keys(up.activityStatus).length).toBeGreaterThan(20);
    expect(up.schemaVersion).toBe("govos/3.0");
  });
  it("blueprint includes the organisation, change and ethics section", () => {
    const sections = bp(createSeed()).sections.map((s) => s.id);
    expect(sections).toContain("orgchange");
  });
});
