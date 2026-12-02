import { describe, expect, it } from "vitest";
import { KNOWLEDGE_AREAS, ALL_ARTEFACTS } from "@/domain/knowledge";
import { PRACTICE_ACTIVITIES, PRACTICE_METRICS, PRACTICE_TECHNIQUES } from "@/domain/practice";
import { FRAMEWORKS } from "@/domain/frameworks";
import { STARTER_ROLES } from "@/domain/starter-roles";
import { ITEM_GUIDES, OWNER_ROLES, accountabilityGuideId, capabilityGuideId, guideFor, ownerLabel, policyGuideId } from "@/domain/item-guides";
import { EVIDENCE_KIND_LABELS } from "@/domain/engine/delivery";
import { createSeed } from "@/domain/seed";

const catalogueIds = () => {
  const ids: string[] = [];
  ids.push(...PRACTICE_ACTIVITIES.map((a) => a.id), ...ALL_ARTEFACTS.map((a) => a.id), ...PRACTICE_TECHNIQUES.map((t) => t.id), ...PRACTICE_METRICS.map((x) => x.id));
  for (const ar of KNOWLEDGE_AREAS) {
    ids.push(...ar.capabilities.map(capabilityGuideId));
    ids.push(...ar.policy.statements.map((_, i) => policyGuideId(ar.id, i + 1)));
    ids.push(...ar.activities.map((a) => accountabilityGuideId(ar.id, a.name)));
  }
  return ids;
};

describe("item guides cover the whole catalogue", () => {
  it("has a guide for every checklist item, output, method, measure, chip, policy statement and accountability", () => {
    const missing = catalogueIds().filter((id) => !guideFor(id));
    expect(missing).toEqual([]);
  });
  it("has no guide that points at nothing", () => {
    const known = new Set(catalogueIds());
    const orphans = Object.keys(ITEM_GUIDES).filter((id) => !known.has(id));
    expect(orphans).toEqual([]);
  });
  it("derives the kind from the id", () => {
    expect(guideFor("dq-a1")?.kind).toBe("practice");
    expect(guideFor("dq-rules")?.kind).toBe("output");
    expect(guideFor("dq-t1")?.kind).toBe("method");
    expect(guideFor("dq-m1")?.kind).toBe("measure");
  });
});

describe("item guide content quality", () => {
  const all = Object.values(ITEM_GUIDES);
  it("gives each guide a definition, 3-5 concrete steps, deliverables, done-when points and an owner", () => {
    for (const g of all) {
      const light = g.kind === "capability";
      expect(g.definition.length, g.id).toBeGreaterThanOrEqual(light ? 25 : 40);
      expect(g.definition.length, g.id).toBeLessThanOrEqual(320);
      expect(g.steps.length, g.id).toBeGreaterThanOrEqual(3);
      expect(g.steps.length, g.id).toBeLessThanOrEqual(5);
      expect(g.deliverables.length, g.id).toBeGreaterThanOrEqual(1);
      expect(g.deliverables.length, g.id).toBeLessThanOrEqual(4);
      expect(g.done.length, g.id).toBeGreaterThanOrEqual(g.kind === "practice" || g.kind === "output" ? 2 : 1);
      expect(g.done.length, g.id).toBeLessThanOrEqual(4);
      expect(OWNER_ROLES[g.owner], g.id).toBeDefined();
    }
  });
  it("writes steps as real sentences, not one-word prompts", () => {
    for (const g of all) {
      const words = g.steps.map((s) => s.trim().split(/\s+/).length);
      expect(Math.min(...words), `${g.id}: ${g.steps.join(" / ")}`).toBeGreaterThanOrEqual(2);
      expect(words.reduce((a, b) => a + b, 0) / words.length, g.id).toBeGreaterThanOrEqual(4);
    }
  });
  it("names evidence types that exist, and only the practice and output items need evidence", () => {
    for (const g of all) {
      for (const d of g.deliverables) {
        expect(d.label.length, g.id).toBeGreaterThan(3);
        for (const k of d.kinds) expect(EVIDENCE_KIND_LABELS[k], `${g.id}:${k}`).toBeDefined();
      }
    }
    for (const g of all.filter((x) => x.kind === "practice" || x.kind === "output")) {
      expect(g.deliverables.every((d) => d.kinds.length > 0), g.id).toBe(true);
    }
  });
  it("only cites references that exist in the framework list", () => {
    for (const g of all) for (const r of g.refs) expect(FRAMEWORKS[r.id], `${g.id}:${r.id}`).toBeDefined();
  });
  it("does not use the old exam wording", () => {
    expect(JSON.stringify(all)).not.toMatch(/\bchapter\b|knowledge area/i);
  });
  it("makes every step and criterion unique within its guide", () => {
    for (const g of all) { expect(new Set(g.steps).size, g.id).toBe(g.steps.length); expect(new Set(g.done).size, g.id).toBe(g.done.length); }
  });
});

describe("owner roles", () => {
  it("point at starter roles that exist, or at a generic business role", () => {
    for (const [key, o] of Object.entries(OWNER_ROLES)) {
      if (o.roleId) { const r = STARTER_ROLES.find((x) => x.id === o.roleId); expect(r, key).toBeDefined(); expect(r?.name, key).toBe(o.label); }
    }
  });
  it("uses the model's own role name when it differs from the starter label", () => {
    const m = createSeed();
    expect(ownerLabel(m, "lead")).toBe("Head of Data Governance");
    expect(ownerLabel(m, "steward")).toBe("Data Steward");
    expect(ownerLabel(m, "cdo")).toBe("Chief Data Officer");
  });
});
