import { describe, expect, it } from "vitest";
import { createSeed, upgradeModel } from "@/domain/seed";
import { MISSIONS } from "@/domain/missions";
import { KNOWLEDGE_AREAS, ALL_ARTEFACTS } from "@/domain/knowledge";
import { areaScores, buildRoadmap, catalogWeaknesses, glossaryStats, lineagePath, nextTermStatus, policyLibraryMarkdown, termBlockers } from "@/domain/engine/knowledge";
import { approveWithFirstReviewer, deliverFully } from "@/domain/engine/delivery";
import { findWeaknesses } from "@/domain/engine/validation";
import type { ModelState } from "@/domain/types";

describe("internal practice catalogue", () => {
  it("rolls fifteen catalogue entries into the six missions", () => {
    expect(KNOWLEDGE_AREAS).toHaveLength(15);
    expect(MISSIONS).toHaveLength(6);
    for (const a of KNOWLEDGE_AREAS) {
      expect(MISSIONS.some((m) => m.id === a.missionId), a.id).toBe(true);
      expect(a.artefacts.length).toBeGreaterThanOrEqual(3);
      expect(a.policy.statements.length).toBeGreaterThanOrEqual(3);
      expect(a.activities.length).toBeGreaterThanOrEqual(2);
    }
    for (const m of MISSIONS) expect(KNOWLEDGE_AREAS.some((a) => a.missionId === m.id), m.id).toBe(true);
  });
  it("template RACI references real roles and has exactly one accountable role per activity", () => {
    const m = createSeed();
    for (const a of KNOWLEDGE_AREAS) for (const act of a.activities) {
      for (const r of [act.A, ...act.R, ...act.C, ...act.I]) expect(m.roles.some((x) => x.id === r), `${a.id}: ${r}`).toBe(true);
      expect(act.R.length).toBeGreaterThan(0);
    }
  });
  it("artefact ids are unique and all have a seeded status", () => {
    const ids = ALL_ARTEFACTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const m = createSeed();
    for (const id of ids) expect(m.artefacts[id], id).toBeDefined();
  });
});

describe("coverage and roadmap", () => {
  it("scores every area between 0 and 100 and reacts to artefact approval", () => {
    const m = createSeed();
    const before = areaScores(m).find((s) => s.area.id === "content")!;
    expect(before.coverage).toBeGreaterThanOrEqual(0);
    expect(before.coverage).toBeLessThanOrEqual(100);
    const up = structuredClone(m);
    for (const a of before.area.artefacts) up.artefacts[a.id] = "Approved";
    expect(areaScores(up).find((s) => s.area.id === "content")!.coverage).toBeGreaterThan(before.coverage);
  });
  it("flags areas whose accountable role is vacant", () => {
    const m = createSeed();
    m.roles.find((r) => r.id === "r-architect")!.holder = null;
    expect(areaScores(m).find((s) => s.area.id === "architecture")!.vacantAccountable.length).toBeGreaterThan(0);
    expect(buildRoadmap(m).some((i) => i.kind === "accountability" && i.area === "Run the data estate")).toBe(true);
  });
  it("builds a phased roadmap from gaps and artefacts and empties when everything is in place", () => {
    const m = createSeed();
    const items = buildRoadmap(m);
    expect(items.some((i) => i.kind === "artefact")).toBe(true);
    expect(items.some((i) => i.kind === "maturity")).toBe(true);
    const done: ModelState = structuredClone(m);
    for (const a of ALL_ARTEFACTS) { done.artefacts[a.id] = "Approved"; deliverFully(done, a.id); approveWithFirstReviewer(done, a.id); }
    for (const q of done.questions) done.answers[q.id] = 5;
    expect(buildRoadmap(done)).toHaveLength(0);
  });
  it("generates a policy library naming the model's roles", () => {
    const md = policyLibraryMarkdown(createSeed());
    for (const a of KNOWLEDGE_AREAS) expect(md).toContain(a.policy.title);
    expect(md).toContain("Head of Data Governance");
  });
});

describe("glossary and lineage", () => {
  it("term lifecycle moves Draft → In review → Approved and blocks approval without owner", () => {
    expect(nextTermStatus("Draft")).toBe("In review");
    expect(nextTermStatus("In review")).toBe("Approved");
    expect(nextTermStatus("Approved")).toBeNull();
    const seg = createSeed().terms.find((t) => t.id === "t-segment")!;
    expect(termBlockers(seg)).toContain("Needs an owner before approval");
  });
  it("reports glossary stats and catalogue weaknesses in the demo", () => {
    const m = createSeed();
    const st = glossaryStats(m, Date.parse("2026-11-25"));
    expect(st.approved).toBeGreaterThan(5);
    expect(st.overdue).toBeGreaterThan(0);
    const ws = catalogWeaknesses(m, Date.parse("2026-11-25"));
    expect(ws.some((w) => /Manual, uncontrolled flow/.test(w.title))).toBe(true);
    expect(ws.some((w) => /past its review date|Deprecated term/.test(w.title))).toBe(true);
    expect(findWeaknesses(m).some((w) => w.category === "Storage & Operations")).toBe(true);
  });
  it("traces lineage of a CDE from source to report", () => {
    const p = lineagePath(createSeed(), "cde-rev");
    expect(p.has("s-erp")).toBe(true);
    expect(p.has("s-stat")).toBe(true);
  });
  it("upgrades a 2.0 model in place, keeping edits and adding catalogue data", () => {
    const old = createSeed() as unknown as Record<string, unknown>;
    old["schemaVersion"] = "govos/2.0";
    for (const k of ["terms", "systems", "flows", "artefacts"]) delete old[k];
    (old["questions"] as unknown[]).splice(24);
    (old["roles"] as { id: string; holder: string | null }[])[0]!.holder = "Edited Name";
    const up = upgradeModel(old as unknown as ModelState);
    expect(up.roles[0]!.holder).toBe("Edited Name");
    expect(up.questions).toHaveLength(18);
    expect(up.orgModel).toBeDefined();
    expect(up.ethicsReviews.length).toBeGreaterThan(0);
    expect(up.terms.length).toBeGreaterThan(0);
    expect(() => areaScores(up)).not.toThrow();
  });
});

describe("operating model processes", () => {
  it("has processes, controls and decision rights for security, master data, reporting, retention and AI data", () => {
    const m = createSeed();
    for (const id of ["p-access", "p-mdm", "p-report-cert", "p-retention", "p-ai-data"]) {
      expect(m.processes.some((p) => p.id === id), id).toBe(true);
      expect(m.controls.some((c) => c.linkedProcessId === id), id).toBe(true);
      for (const r of Object.keys(m.raci[id] ?? {})) expect(m.roles.some((x) => x.id === r), r).toBe(true);
    }
    expect(findWeaknesses(m).some((w) => w.title === 'Multiple Accountable roles on "Master data change request"')).toBe(true);
  });
  it("upgrade from 2.0 adds the new processes with their RACI rows", () => {
    const old = createSeed();
    old.schemaVersion = "govos/2.0";
    old.processes = old.processes.slice(0, 6);
    for (const k of ["p-access", "p-mdm", "p-report-cert", "p-retention", "p-ai-data"]) delete old.raci[k];
    const up = upgradeModel(old);
    expect(up.processes).toHaveLength(11);
    expect(up.raci["p-access"]?.["r-sales-owner"]).toBe("A");
  });
});
