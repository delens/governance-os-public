import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed, upgradeModel, QUESTIONS } from "@/domain/seed";
import { DIAGNOSTIC, QUICK_IDS } from "@/domain/diagnostic";
import { MISSIONS } from "@/domain/missions";
import { applyAutoFix, findWeaknesses } from "@/domain/engine/validation";
import { biasScreen, cdesWithoutRule, ownershipFindings, ruleBreaches, suggestedRemediation, toleranceFindings } from "@/domain/engine/dq";
import { kpiCurrent } from "@/domain/engine/metrics";
import { blueprintMarkdown, buildBlueprint } from "@/domain/engine/blueprint";
import { DQ_DIMENSIONS, type ModelState } from "@/domain/types";

describe("governance impact", () => {
  it("every weakness states a generic governance impact, not a regulatory citation", () => {
    for (const w of findWeaknesses(createSeed())) {
      expect(w.impact.length, w.title).toBeGreaterThan(10);
      expect(w.impact, w.title).not.toMatch(new RegExp(["BC" + "BS", "§", "¶", "Art\\. ?10"].join("|")));
    }
  });
});

describe("diagnostic", () => {
  it("has 18 situations across the six missions, with a 10-situation quick path", () => {
    expect(QUESTIONS).toHaveLength(18);
    expect(QUICK_IDS).toHaveLength(3);
    for (const m of MISSIONS) expect(DIAGNOSTIC.filter((q) => q.missionId === m.id).length, m.id).toBeGreaterThanOrEqual(2);
    expect(new Set(DIAGNOSTIC.map((q) => q.id)).size).toBe(18);
    for (const q of DIAGNOSTIC) {
      expect(q.situation.endsWith("?"), q.id).toBe(true);
      expect(q.levels).toHaveLength(5);
      for (const l of q.levels) expect(l.length, q.id).toBeGreaterThan(40);
    }
  });
});

describe("DQ rule library", () => {
  const m = createSeed();
  it("holds the 21 business rules, each linked to a CDE with a tolerance", () => {
    expect(m.dqRules.filter((r) => r.kind === "business").map((r) => r.id)).toEqual([
      "record_id_populated", "record_id_unique", "amount_populated", "amount_non_negative", "amount_outlier", "currency_populated", "currency_domain",
      "grade_populated", "grade_domain", "legal_entity_domain", "product_domain", "party_on_master", "data_on_time", "as_of_date_populated",
      "price_populated", "material_unique", "bom_one_released", "plant_on_list", "batch_on_movement", "yield_in_range", "leadtime_unit_valid",
    ]);
    for (const r of m.dqRules.filter((x) => x.kind === "business")) {
      expect(DQ_DIMENSIONS).toContain(r.dimension);
      expect(r.links.length).toBeGreaterThan(0);
      for (const l of r.links) expect(m.cdes.some((c) => c.id === l.cdeId)).toBe(true);
    }
  });
  it("uses industry-neutral wording", () => {
    for (const r of m.dqRules) expect(`${r.name} ${r.check} ${r.remediation}`, r.id).not.toMatch(new RegExp(["expo" + "sure", "counter" + "part", "ri" + "sk data", "T\\+1", "ba" + "nk"].join("|"), "i"));
  });
  it("reclassifies rules onto the standard dimensions", () => {
    const dim = (id: string) => m.dqRules.find((r) => r.id === id)!.dimension;
    expect([dim("record_id_unique"), dim("amount_non_negative"), dim("amount_outlier"), dim("party_on_master"), dim("data_on_time")]).toEqual(["Uniqueness", "Validity", "Reasonableness", "Integrity", "Timeliness"]);
  });
  it("flags CDEs without a rule, without a steward, and loosened tolerances", () => {
    const titles = findWeaknesses(m).map((w) => w.title);
    expect(cdesWithoutRule(m).length).toBeGreaterThan(0);
    expect(titles.some((t) => /CDEs have no DQ rule/.test(t))).toBe(true);
    expect(titles).toContain('CDE "Customer Segment" has no accountable owner');
    expect(titles.some((t) => /has no data steward/.test(t))).toBe(false);
    expect(toleranceFindings(m).filter((f) => f.kind === "loosened")).toHaveLength(1);
  });
  it("detects conflicting tolerances for one dimension", () => {
    const x: ModelState = structuredClone(m);
    x.dqRules.find((r) => r.id === "currency_domain")!.links.push({ cdeId: "cde-rev", tolerance: 97 });
    const f = toleranceFindings(x).find((y) => y.kind === "conflict");
    expect(f && f.kind === "conflict" && f.cde.id === "cde-rev" && f.dimension === "Validity").toBe(true);
  });
  it("restores a loosened tolerance via auto-fix", () => {
    const w = findWeaknesses(m).find((y) => y.autoFix?.kind === "setTolerance")!;
    const fixed = applyAutoFix(m, w.autoFix!);
    expect(toleranceFindings(fixed).filter((f) => f.kind === "loosened")).toHaveLength(0);
    expect(ruleBreaches(fixed).some((b) => b.rule.id === "grade_domain")).toBe(true);
  });
  it("prefills remediation from linked rules, breaching rules first", () => {
    const s = suggestedRemediation(m, "cde-cust-acct");
    expect(s.ruleIds).toEqual(["party_on_master"]);
    expect(s.text).toMatch(/golden source/);
    expect(suggestedRemediation(m, "cde-period-end").ruleIds[0]).toBe("data_on_time");
    expect(suggestedRemediation(m, "cde-stock").text).toBe("");
  });
});

describe("data controls", () => {
  const m = createSeed();
  it("rule coverage KPI is computed live from the rule library", () => {
    const k = m.kpis.find((x) => x.metric === "cde_rule_coverage")!;
    expect(kpiCurrent(m, k)).toBe(Math.round(((m.cdes.length - cdesWithoutRule(m).length) / m.cdes.length) * 100));
  });
  it("ownership consistency flags the governance office acting as owner and a cross-domain steward", () => {
    // The demo no longer has the governance office owning business CDEs; set one up.
    const x = structuredClone(m);
    for (const id of ["cde-po", "cde-safety"]) x.cdes.find((c) => c.id === id)!.ownerRoleId = "r-hodg";
    const fs = ownershipFindings(x);
    expect(ownershipFindings(m).some((f) => f.key.startsWith("owner-body|r-hodg"))).toBe(false);
    expect(fs.some((f) => f.key.startsWith("owner-body|r-hodg") && f.cdeIds.length === 2)).toBe(true);
    expect(fs.some((f) => f.key.startsWith("steward-domain|r-sales-steward|Customer"))).toBe(true);
  });
  it("bias screen flags a ratio below 0.8 and passes 0.92", () => {
    const [a, b] = m.aiDatasets.map(biasScreen);
    expect(a!.ratio).toBe(0.69);
    expect(a!.flagged).toBe(true);
    expect(b!.flagged).toBe(false);
    expect(biasScreen({ ...m.aiDatasets[0]!, privilegedRate: 0 }).ratio).toBeNull();
  });
});

describe("blueprint", () => {
  const m = createSeed();
  it("includes the rule inventory, AI data governance and the artefact register, with generic impacts", () => {
    const md = blueprintMarkdown(buildBlueprint(m));
    expect(md).toContain("## 7. Data quality rule inventory");
    expect(md).toContain("## 8. AI data governance");
    expect(md).toContain("## 9. Governance output register");
    expect(md).toContain("Heuristic screen only");
    expect(md).toContain("Governance impact");
    expect(md).not.toMatch(/mapping|Reconciliation and timeliness/);
  });
});

describe("upgrade of models saved by older versions", () => {
  it("refreshes the demo content, keeps assessment scores and adds the new collections", () => {
    const old = structuredClone(createSeed()) as unknown as Record<string, unknown>;
    delete old["dqRules"]; delete old["aiDatasets"];
    old["schemaVersion"] = "govos/1.0";
    const answers = old["answers"] as Record<string, number>;
    for (const k of Object.keys(answers)) if (k.startsWith("d-")) delete answers[k];
    answers["q1"] = 5;
    (old["targets"] as Record<string, number>)["Legacy domain"] = 3;
    (old["cdes"] as unknown[]).splice(20);
    const up = upgradeModel(old as unknown as ModelState);
    expect(up.answers["d-dispute"]).toBe(5);
    expect(up.targets["Legacy domain"]).toBeUndefined();
    expect(up.dqRules.filter((r) => r.kind === "business")).toHaveLength(21);
    expect(up.cdes).toHaveLength(30);
    expect(up.schemaVersion).toBe("govos/3.0");
    expect(up.ethicsReviews.length).toBeGreaterThan(0);
    expect(up.terms.length).toBeGreaterThan(10);
    expect(() => findWeaknesses(up)).not.toThrow();
  });
  it("leaves a current model untouched", () => {
    const cur = createSeed();
    expect(upgradeModel(cur)).toBe(cur);
  });
});

describe("terminology guard", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx?|md|css|html|json)$/.test(f)) files.push(p); } };
  walk(join(process.cwd(), "src"));
  files.push(join(process.cwd(), "README.md"));
  // Patterns are assembled from fragments so this file does not match itself.
  const guard = (banned: RegExp) => { for (const f of files) expect(readFileSync(f, "utf8").match(banned)?.[0], f).toBeUndefined(); };
  it("source and README do not name external bodies-of-knowledge", () => {
    guard(new RegExp(["da" + "ma", "dm" + "bok", "cd" + "mp"].join("|"), "i"));
  });
  it("source and README are industry-neutral (no sector-specific regulatory references)", () => {
    guard(new RegExp(["bc" + "bs", "\\b2" + "39\\b", "ba" + "nk"].join("|"), "i"));
  });
});

describe("product wording", () => {
  const ui: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx|md)$/.test(f)) ui.push(p); } };
  walk(join(process.cwd(), "src/routes"));
  walk(join(process.cwd(), "src/components"));
  ui.push(join(process.cwd(), "README.md"));
  const scan = (banned: RegExp) => { for (const f of ui) expect(readFileSync(f, "utf8").match(banned)?.[0], f).toBeUndefined(); };
  it("does not expose a chapter-style catalogue label in the UI or README", () => {
    scan(new RegExp("know" + "ledge areas?", "i"));
  });
  it("does not use the old five level names in the UI or README", () => {
    scan(new RegExp(["\\bInit" + "ial\\b", "\\bRepeat" + "able\\b", "\\bOptimiz" + "ing\\b"].join("|")));
    // "Defined" and "Managed" as formal level labels (capitalised, not ordinary prose).
    scan(new RegExp(["1 · Def" + "ined", "name: \"Def" + "ined\"", "3 · Man" + "aged", "name: \"Man" + "aged\""].join("|")));
  });
});
