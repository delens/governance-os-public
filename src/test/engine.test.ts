import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { SCENARIOS } from "@/domain/scenarios";
import { applyAutoFix, findWeaknesses, healthScore } from "@/domain/engine/validation";
import { defaultChoices, simulate } from "@/domain/engine/simulation";
import { blueprintMarkdown, buildBlueprint } from "@/domain/engine/blueprint";
import { checkRaciRow } from "@/domain/engine/raci";
import { useGov } from "@/store/model";
import { issueTrend } from "@/domain/engine/dq";

describe("weakness detection on the demo seed", () => {
  const m = createSeed();
  const ws = findWeaknesses(m);
  it("finds the deliberate flaws", () => {
    const titles = ws.map((w) => w.title).join("\n");
    expect(titles).toMatch(/Multiple Accountable roles on "CDE certification"/);
    expect(titles).toMatch(/No Accountable role on "Policy exception"/);
    expect(titles).toMatch(/Supply Chain Data Owner vacant with no backup/);
    expect(titles).toMatch(/dead end/i);
    expect(titles).toMatch(/Inventory on Hand/);
    expect(ws[0]!.severity).toBe("critical");
    expect(healthScore(ws)).toBeLessThan(60);
  });
  it("every auto-fix removes its weakness and health improves", () => {
    let cur = m;
    for (let i = 0; i < 60; i++) {
      const w = findWeaknesses(cur).find((x) => x.autoFix);
      if (!w) break;
      const next = applyAutoFix(cur, w.autoFix!);
      expect(findWeaknesses(next).some((x) => x.title === w.title && JSON.stringify(x.autoFix) === JSON.stringify(w.autoFix))).toBe(false);
      cur = next;
    }
    expect(findWeaknesses(cur).some((x) => x.autoFix)).toBe(false);
    expect(healthScore(findWeaknesses(cur))).toBeGreaterThan(healthScore(ws));
    expect(checkRaciRow(cur, "p-cde-cert").aRoles).toHaveLength(1);
  });
});

describe("simulation", () => {
  const m = createSeed();
  it("pauses at the first decision point without choices", () => {
    const r = simulate(m, SCENARIOS[0]!, {});
    expect(r.pendingDecision?.id).toBe("a1");
  });
  it.each(SCENARIOS.map((s) => [s.code, s] as const))("scenario %s completes with default choices", (_code, sc) => {
    const r = simulate(m, sc, defaultChoices(sc));
    expect(r.pendingDecision).toBeUndefined();
    expect(r.events.length).toBeGreaterThan(2);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
  it("fixing the model improves scenario C", () => {
    const sc = SCENARIOS.find((s) => s.code === "C")!;
    const before = simulate(m, sc, defaultChoices(sc));
    let fixed = m;
    for (let i = 0; i < 60; i++) { const w = findWeaknesses(fixed).find((x) => x.autoFix); if (!w) break; fixed = applyAutoFix(fixed, w.autoFix!); }
    const after = simulate(fixed, sc, defaultChoices(sc));
    expect(after.score).toBeGreaterThanOrEqual(before.score);
  });
});

describe("blueprint and store", () => {
  it("builds 11 blueprint sections", () => {
    const bp = buildBlueprint(createSeed());
    expect(bp.sections).toHaveLength(18);
    expect(blueprintMarkdown(bp)).toContain("30/60/90");
  });
  it("edits, exports, re-imports and resets", () => {
    const s = useGov.getState();
    s.resetDemo();
    s.setAnswer("d-dispute", 5);
    s.cycleRaci("p-policy", "r-cdo");
    s.advanceIssue("DQ-1046");
    const exported = JSON.stringify(useGov.getState().model);
    expect(useGov.getState().model.answers["d-dispute"]).toBe(5);
    expect(useGov.getState().model.dqIssues.find((i) => i.id === "DQ-1046")!.stage).toBe("Triage");
    s.resetDemo();
    expect(useGov.getState().model.answers["d-dispute"]).toBe(3);
    s.importModel(JSON.parse(exported));
    expect(useGov.getState().model.answers["d-dispute"]).toBe(5);
    s.resetDemo();
    expect(useGov.getState().model.version).toBe(1);
  });
});

describe("starter diagnostics", () => {
  it("every month of the 6-month issue trend has activity", () => {
    const t = issueTrend(createSeed());
    expect(t).toHaveLength(6);
    for (const x of t) expect(x.opened + x.closed).toBeGreaterThan(0);
    const current = new Date().toISOString().slice(0, 7);
    expect(t[t.length - 1]?.month).toBe(current);
  });
  it("applyAllFixes raises health and leaves no autoFix", () => {
    useGov.getState().resetDemo();
    const before = healthScore(findWeaknesses(useGov.getState().model));
    const v = useGov.getState().model.version;
    useGov.getState().applyAllFixes();
    const m = useGov.getState().model;
    expect(healthScore(findWeaknesses(m))).toBeGreaterThan(before);
    expect(findWeaknesses(m).some((w) => w.autoFix)).toBe(false);
    expect(m.version).toBe(v + 1);
  });
});
