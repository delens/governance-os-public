import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed, upgradeModel, SCHEMA_VERSION } from "../domain/seed";
import { createBlankModel } from "../domain/engine/from-answers";
import {
  DEFAULT_BANDS, bandStatus, bandLabel, bandsFromMinimum, bandSummary, businessRules, effectivePassRate, linkBands, newBusinessRule, newTechnicalRule,
  normalizeDqRule, rollup, ruleBreaches, ruleSplitFindings, technicalRules, technicalRulesFor,
} from "../domain/engine/dq";
import { findWeaknesses } from "../domain/engine/validation";
import { buildBlueprint } from "../domain/engine/blueprint";
import { buildReport } from "../domain/engine/report";
import { buildNordvik, NORDVIK } from "../domain/examples/nordvik";
import type { DQRule, ModelState } from "../domain/types";

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("threshold bands", () => {
  it("default to 99 / 97.5 / 95", () => {
    expect(DEFAULT_BANDS).toEqual({ target: 99, acceptable: 97.5, minimum: 95 });
  });
  it("read green at or above acceptable, amber from the minimum, red below it", () => {
    const b = DEFAULT_BANDS;
    expect(bandStatus(99.5, b)).toBe("green");
    expect(bandStatus(97.5, b)).toBe("green");
    expect(bandStatus(97.4, b)).toBe("amber");
    expect(bandStatus(95, b)).toBe("amber");
    expect(bandStatus(94.9, b)).toBe("red");
    expect(bandLabel(99, b)).toBe("On target");
    expect(bandLabel(98, b)).toBe("Acceptable or better");
  });
  it("are derived from a saved minimum in order", () => {
    expect(bandsFromMinimum(95)).toEqual(DEFAULT_BANDS);
    expect(bandsFromMinimum(98)).toEqual({ target: 99, acceptable: 98.5, minimum: 98 });
    expect(bandsFromMinimum(99.5)).toEqual({ target: 100, acceptable: 99.8, minimum: 99.5 });
    expect(bandsFromMinimum(100)).toEqual({ target: 100, acceptable: 100, minimum: 100 });
    for (const x of [80, 90, 95, 96, 97, 98, 99, 99.5, 100]) {
      const b = bandsFromMinimum(x);
      expect(b.minimum <= b.acceptable && b.acceptable <= b.target, String(x)).toBe(true);
    }
  });
  it("can be set per CDE", () => {
    const m = createSeed();
    const r = m.dqRules.find((x) => x.id === "amount_populated")!;
    const l = r.links.find((x) => x.cdeId === "cde-rev")!;
    expect(linkBands(r, l)).toEqual({ target: 99.9, acceptable: 99.5, minimum: 99 });
    expect(bandStatus(effectivePassRate(m, r), linkBands(r, l))).toBe("amber");
  });
});

describe("business and technical rules in the Halvard demo", () => {
  const m = createSeed();
  it("has 16 business rules with a business owner and 12 technical rules", () => {
    expect(businessRules(m)).toHaveLength(16);
    expect(technicalRules(m)).toHaveLength(12);
    for (const r of businessRules(m)) expect(m.roles.some((x) => x.id === r.ownerRoleId), r.id).toBe(true);
    for (const t of technicalRules(m)) {
      expect(t.links).toEqual([]);
      expect(t.expression, t.id).toBeTruthy();
      expect(m.systems.some((s) => s.id === t.systemId), t.id).toBe(true);
      expect(m.roles.some((x) => x.id === t.technicalOwnerRoleId), t.id).toBe(true);
      const biz = m.dqRules.find((x) => x.id === t.implementsRuleId)!;
      expect(biz.kind).toBe("business");
      expect(t.dimension).toBe(biz.dimension);
    }
    expect(ruleSplitFindings(m)).toEqual([]);
  });
  it("rolls technical results up into the business rule as the weakest one", () => {
    const party = m.dqRules.find((x) => x.id === "party_on_master")!;
    const ru = rollup(m, party);
    expect(ru.rolledUp).toBe(true);
    expect(ru.from.map((x) => x.id).sort()).toEqual(["t_crm_account_on_mdm", "t_erp_customer_on_mdm"]);
    expect(ru.passRate).toBe(97.8);
    expect(ru.weakest?.id).toBe("t_erp_customer_on_mdm");
    const own = m.dqRules.find((x) => x.id === "amount_non_negative")!;
    expect(rollup(m, own)).toMatchObject({ rolledUp: false, passRate: own.passRate });
  });
  it("keeps the demo figures: rolled-up results equal the stored business results", () => {
    for (const r of businessRules(m)) if (technicalRulesFor(m, r.id).length) expect(effectivePassRate(m, r), r.id).toBe(r.passRate);
    expect(ruleBreaches(m).map((b) => b.rule.id).sort()).toEqual(["data_on_time", "leadtime_unit_valid", "party_on_master", "price_populated"]);
  });
  it("shows a mix of green, amber and red", () => {
    const s = bandSummary(m);
    expect(s.green).toBeGreaterThan(0);
    expect(s.amber).toBeGreaterThan(0);
    expect(s.red).toBe(4);
    expect(s.total).toBe(s.green + s.amber + s.red);
  });
  it("drives a technical change through to the business result and the breaches", () => {
    const x = structuredClone(m);
    x.dqRules.find((r) => r.id === "t_dwh_net_revenue_notnull")!.passRate = 90;
    expect(effectivePassRate(x, x.dqRules.find((r) => r.id === "amount_populated")!)).toBe(90);
    expect(ruleBreaches(x).some((b) => b.rule.id === "amount_populated")).toBe(true);
  });
});

describe("rule set checks", () => {
  it("flag a technical rule without a business rule, expression, system or owner, and bands out of order", () => {
    const m = createSeed();
    const t = newTechnicalRule(m);
    delete t.implementsRuleId;
    t.systemId = "nope";
    t.technicalOwnerRoleId = null;
    t.expression = "";
    const b: DQRule = { ...newBusinessRule(m), id: "b-x", ownerRoleId: null, target: 95, acceptable: 97, threshold: 96 };
    m.dqRules.push(t, b);
    const problems = ruleSplitFindings(m).map((f) => f.problem).sort();
    expect(problems).toEqual(["bands-order", "no-expression", "no-implements", "no-owner", "no-system", "no-tech-owner"]);
    const titles = findWeaknesses(m).filter((w) => w.category === "DQ rules").map((w) => w.title).join(" | ");
    expect(titles).toMatch(/technical rule: no rule expression/);
    expect(titles).toMatch(/business rule: no business owner/);
  });
  it("new rules start from the default bands and inherit them for technical rules", () => {
    const m = createSeed();
    const b = newBusinessRule(m);
    expect([b.target, b.acceptable, b.threshold]).toEqual([99, 97.5, 95]);
    const t = newTechnicalRule(m, "grade_domain");
    expect(t.implementsRuleId).toBe("grade_domain");
    expect(t.threshold).toBe(98);
    expect(t.kind).toBe("technical");
  });
});

describe("migration of saved models", () => {
  const legacyRules = (m: ModelState) => m.dqRules.filter((r) => r.kind === "business").map((r) => {
    const { kind: _k, target: _t, acceptable: _a, ownerRoleId: _o, ...rest } = r;
    return rest;
  });
  it("turns a saved demo's rules into business rules with bands and owners and adds the demo technical rules", () => {
    const seed = createSeed();
    // A demo saved before round 2: no registers and no price / lead-time rules yet.
    const { masterEntities: _me, codeLists: _cl, processingActivities: _pa, ...before } = seed;
    const old = { ...before, schemaVersion: SCHEMA_VERSION, dqRules: legacyRules(seed).filter((r) => r.id !== "price_populated" && r.id !== "leadtime_unit_valid") } as unknown as ModelState;
    const up = upgradeModel(old);
    expect(businessRules(up)).toHaveLength(16);
    expect(technicalRules(up)).toHaveLength(12);
    const grade = up.dqRules.find((r) => r.id === "grade_domain")!;
    expect([grade.target, grade.acceptable, grade.threshold]).toEqual([99, 98.5, 98]);
    expect(grade.ownerRoleId).toBe("r-sales-owner");
    expect(ruleSplitFindings(up)).toEqual([]);
  });
  it("gives an own model bands and owners but never demo technical rules", () => {
    const blank = createBlankModel();
    const rule = { id: "r1", name: "Country present", dimension: "Completeness", check: "Every customer has a country.", threshold: 95, passRate: 96, links: [], remediation: "" };
    const up = upgradeModel({ ...blank, dqRules: [rule] } as unknown as ModelState);
    expect(up.dqRules).toHaveLength(1);
    expect(up.dqRules[0]).toMatchObject({ kind: "business", target: 99, acceptable: 97.5, threshold: 95 });
  });
  it("normalizes broken numbers", () => {
    const r = normalizeDqRule({ id: "x", name: "x", dimension: "Validity", check: "", threshold: 140, passRate: Number.NaN, links: [], remediation: "" } as unknown as DQRule);
    expect(r.threshold).toBe(100);
    expect(r.passRate).toBe(100);
    expect(r.kind).toBe("business");
  });
});

describe("outputs", () => {
  const m = createSeed();
  it("the blueprint lists business and technical rules with levels and cites ISO 8000-8", () => {
    const s = buildBlueprint(m).sections.find((x) => x.id === "dq-rules")!;
    expect(s.md).toContain("| Business rule | Dimension | Business owner | Levels (T / A / M)");
    expect(s.md).toContain("| Technical rule | Implements | System | Field | Expression | Technical owner | Pass |");
    expect(s.md).toContain("ISO 8000-8");
    expect(s.md).toContain("RED");
  });
  it("the report shows green / amber / red and lists results below acceptable, red first", () => {
    const r = buildReport(m);
    expect(r.dq.business).toBe(16);
    expect(r.dq.technical).toBe(12);
    expect(r.dq.red).toBe(4);
    expect(r.dq.belowAcceptable[0]!.status).toBe("red");
    expect(src("routes/report.tsx")).toContain("r.dq.belowAcceptable");
  });
  it("the export mapping has separate rows for business and technical rules", () => {
    const s = src("routes/export.tsx");
    expect(s).toContain("DQ business rules");
    expect(s).toContain("DQ technical rules");
  });
  it("the rule library explains the levels and the split with ISO 8000-8", () => {
    const s = src("components/gov/DqRules.tsx");
    expect(s).toContain("ISO 8000-8");
    expect(s).toContain("Business rules (");
    expect(s).toContain("Technical rules (");
  });
});

describe("fully completed example", () => {
  const m = buildNordvik(createBlankModel());
  it("is Nordvik Components with every business rule owned and implemented, all green", () => {
    expect(m.orgName).toBe(NORDVIK.orgName);
    expect(m.kind).toBe("own");
    expect(businessRules(m).length).toBeGreaterThan(5);
    for (const r of businessRules(m)) expect(technicalRulesFor(m, r.id).length, r.id).toBeGreaterThan(0);
    expect(ruleSplitFindings(m)).toEqual([]);
    const s = bandSummary(m);
    expect(s.red + s.amber).toBe(0);
  });
  it("survives the upgrade path used when it is loaded", () => {
    const up = upgradeModel(m);
    expect(up.orgName).toBe(NORDVIK.orgName);
    expect(technicalRules(up).length).toBe(technicalRules(m).length);
  });
  it("is offered next to the demo and loaded on demand", () => {
    const s = src("components/gov/StartHere.tsx");
    expect(s).toContain("Load a fully completed example");
    expect(s).toContain('await import("@/domain/examples/nordvik")');
    // The public snapshot has no e2e folder.
    if (existsSync(resolve(__dirname, "../../e2e/nordvik-model.ts"))) expect(src("../e2e/nordvik-model.ts")).toContain('from "../src/domain/examples/nordvik"');
  });
});
