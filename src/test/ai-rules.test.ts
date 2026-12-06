import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "@/domain/seed";
import { AI_CONTROL, AI_KPI, addAiRulesTracking, aiRuleGaps, aiRulesCoverage, applyAiGap, importAiSources, newAiRule, permissionCounts, removeAiRuleFrom, reviewOverdue, ruleNeedsDetails, sensitivityForClassification, today } from "@/domain/engine/ai-rules";
import { kpiCurrent } from "@/domain/engine/metrics";
import { roleReferences, removeRoleFrom } from "@/domain/engine/roles";
import { removeSystemFrom } from "@/domain/engine/estate";
import { applyAllAutoFixes, findWeaknesses } from "@/domain/engine/validation";
import { buildBlueprint } from "@/domain/engine/blueprint";
import { missionForControl, missionForKpi } from "@/domain/engine/links";
import { PAGE_GUIDE, GLOSSARY } from "@/domain/guide";
import { canUse, canUseOnPlan, featureForPath } from "@/lib/cloud/plans";
import { AI_RULES } from "@/domain/seed-ai-rules";
import type { AiRule, ModelState } from "@/domain/types";

const clone = <T>(x: T): T => structuredClone(x);
const rule = (patch: Partial<AiRule>): AiRule => ({ ...newAiRule(), id: "x", source: "Test source", cdeIds: ["cde-cust-id"], ownerRoleId: "r-hodg", sensitivity: "Internal", permission: "Internal AI tools only", tools: "Tool A", logged: true, reviewed: new Date().toISOString().slice(0, 10), ...patch });
const withRules = (rules: AiRule[]): ModelState => { const m = createSeed(); m.aiRules = rules; return m; };
const kinds = (m: ModelState) => aiRuleGaps(m).map((g) => g.kind);

describe("AI data rules: gaps", () => {
  it("raises no gap for a complete rule", () => {
    expect(kinds(withRules([rule({})]))).toEqual([]);
  });
  it("flags no owner, a vacant owner role, and a deleted owner role", () => {
    expect(kinds(withRules([rule({ ownerRoleId: null })]))).toEqual(["owner"]);
    expect(kinds(withRules([rule({ ownerRoleId: "r-sc-owner" })]))).toEqual(["owner"]);
    expect(kinds(withRules([rule({ ownerRoleId: "r-gone" })]))).toEqual(["owner"]);
  });
  it("flags a missing decision but not missing tools for it", () => {
    expect(kinds(withRules([rule({ permission: null, tools: "" })]))).toEqual(["decision"]);
  });
  it("flags personal data marked Allowed, and offers anonymising as the fix", () => {
    const m = withRules([rule({ sensitivity: "Personal data", permission: "Allowed" })]);
    const g = aiRuleGaps(m).find((x) => x.kind === "personal_allowed")!;
    expect(g.action).toEqual({ kind: "setPermission", permission: "Allowed if anonymised" });
    expect(applyAiGap(m, g)).toBe(true);
    expect(m.aiRules[0]!.permission).toBe("Allowed if anonymised");
    expect(kinds(m)).toEqual(["conditions"]);
  });
  it("flags Allowed if anonymised when the conditions are blank", () => {
    expect(kinds(withRules([rule({ permission: "Allowed if anonymised", conditions: "" })]))).toEqual(["conditions"]);
    expect(kinds(withRules([rule({ permission: "Allowed if anonymised", conditions: "Remove names first" })]))).toEqual([]);
  });
  it.each(["", "   \n  "])("flags personal data restricted to internal AI tools with blank conditions (%j)", (conditions) => {
    const m = withRules([rule({ sensitivity: "Personal data", permission: "Internal AI tools only", conditions })]);
    const gaps = aiRuleGaps(m);
    expect(gaps).toHaveLength(1);
    const gap = gaps[0];
    expect(gap?.kind).toBe("conditions");
    expect(gap?.action).toEqual({ kind: "edit" });
    if (!gap) throw new Error("Expected a conditions gap");
    expect(applyAiGap(m, gap)).toBe(false);
    const weakness = findWeaknesses(m).find((w) => w.category === "AI data rules" && w.title.startsWith(`${gap.source}:`) && w.fix === gap.fix);
    expect(weakness?.link.to).toBe("/ai-rules");
    expect(weakness?.autoFix).toBeUndefined();
  });
  it("keeps personal-data internal rules with written conditions out of the gap list", () => {
    expect(kinds(withRules([rule({ sensitivity: "Personal data", conditions: "Summaries only; exclude names and contact details." })]))).toEqual([]);
  });
  it.each(["Internal", "Public"] as const)("does not require conditions for %s data restricted to internal tools", (sensitivity) => {
    expect(kinds(withRules([rule({ sensitivity, conditions: "" })]))).toEqual([]);
  });
  it("requires conditions for Confidential data restricted to internal tools (review C D1)", () => {
    expect(kinds(withRules([rule({ sensitivity: "Confidential", conditions: "" })]))).toEqual(["conditions"]);
    expect(kinds(withRules([rule({ sensitivity: "Confidential", conditions: "Order totals only" })]))).toEqual([]);
  });
  it("preserves the demo’s completed personal-data internal-tool examples", () => {
    const examples = AI_RULES.filter((r) => r.sensitivity === "Personal data" && r.permission === "Internal AI tools only");
    expect(examples.length).toBeGreaterThan(0);
    expect(examples.every((r) => r.conditions.trim().length > 0)).toBe(true);
    expect(aiRuleGaps(withRules(examples)).filter((g) => g.kind === "conditions")).toEqual([]);
  });
  it("flags a review that is overdue or never done, and marks it reviewed today", () => {
    const old = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    expect(reviewOverdue(rule({ reviewed: old }))).toBe(true);
    expect(reviewOverdue(rule({ reviewed: null }))).toBe(true);
    const m = withRules([rule({ reviewed: old })]);
    const g = aiRuleGaps(m)[0]!;
    expect(g.kind).toBe("review");
    applyAiGap(m, g);
    expect(kinds(m)).toEqual([]);
  });
  it("flags missing tools and missing logging only where they matter", () => {
    expect(kinds(withRules([rule({ tools: "" })]))).toEqual(["tools"]);
    expect(kinds(withRules([rule({ tools: "", permission: "Not allowed" })]))).toEqual([]);
    expect(kinds(withRules([rule({ sensitivity: "Confidential", conditions: "Order totals only", logged: false })]))).toEqual(["logging"]);
    expect(kinds(withRules([rule({ sensitivity: "Public", logged: false })]))).toEqual([]);
    const m = withRules([rule({ sensitivity: "Confidential", conditions: "Order totals only", logged: false })]);
    applyAiGap(m, aiRuleGaps(m)[0]!);
    expect(m.aiRules[0]!.logged).toBe(true);
  });
  it("does not fix gaps that need a person", () => {
    const m = withRules([rule({ ownerRoleId: null })]);
    expect(applyAiGap(m, aiRuleGaps(m)[0]!)).toBe(false);
  });
});

describe("AI data rules: demo data and measures", () => {
  it("seeds Halvard rules that show every gap type the page explains", () => {
    const m = createSeed();
    expect(m.aiRules.length).toBeGreaterThanOrEqual(8);
    const found = new Set(kinds(m));
    for (const k of ["owner", "decision", "personal_allowed", "review", "tools", "logging"]) expect(found.has(k as never), k).toBe(true);
    const c = permissionCounts(m);
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(m.aiRules.length);
    expect(c.none).toBeGreaterThan(0);
  });
  it("computes coverage and feeds the live KPI", () => {
    const m = withRules([rule({}), rule({ id: "y", ownerRoleId: null })]);
    expect(aiRulesCoverage(m)).toBe(50);
    expect(aiRulesCoverage(withRules([]))).toBe(0);
    const demo = createSeed();
    const k = demo.kpis.find((x) => x.id === AI_KPI.id)!;
    expect(kpiCurrent(demo, k)).toBe(aiRulesCoverage(demo));
    expect(missionForKpi(k)?.id).toBe("protect");
    expect(missionForControl(demo.controls.find((c) => c.id === AI_CONTROL.id)!)?.id).toBe("protect");
  });
  it("adds the measure and control once", () => {
    const m = createBlankModel();
    // The empty model has no processes, so the control needs one to attach to.
    expect(addAiRulesTracking(clone(m))).toEqual({ kpi: true, control: false });
    m.processes = createSeed().processes;
    expect(addAiRulesTracking(m)).toEqual({ kpi: true, control: true });
    expect(m.kpis.filter((k) => k.metric === "ai_rules_covered")).toHaveLength(1);
    expect(addAiRulesTracking(m)).toEqual({ kpi: false, control: false });
    const d = createSeed();
    expect(addAiRulesTracking(d)).toEqual({ kpi: false, control: false });
    const noSeed = clone(d);
    noSeed.kpis = noSeed.kpis.filter((k) => k.id !== AI_KPI.id);
    noSeed.controls = noSeed.controls.filter((c) => c.id !== AI_CONTROL.id);
    expect(addAiRulesTracking(noSeed)).toEqual({ kpi: true, control: true });
  });
  it("reaches the review list and the blueprint", () => {
    const m = createSeed();
    const ws = findWeaknesses(m).filter((w) => w.category === "AI data rules");
    expect(ws.length).toBe(aiRuleGaps(m).length);
    expect(ws.every((w) => w.link.to === "/ai-rules")).toBe(true);
    const bp = buildBlueprint(m);
    const sec = bp.sections.find((s) => s.title.startsWith("15."))!;
    expect(sec.md).toContain("AI data usage rules");
    expect(sec.md).toContain("Shared mailboxes");
    expect(sec.md).toContain("Conditions");
    expect(sec.md).toContain("Last reviewed");
    expect(bp.sections.map((s) => s.title.split(".")[0])).toEqual(bp.sections.map((_, i) => String(i + 1)));
  });
});

describe("AI data rules: create, edit, delete and references", () => {
  it("creates a blank rule with no decision, and deletes by id", () => {
    const m = withRules([]);
    const r = newAiRule();
    expect(r.permission).toBeNull();
    m.aiRules.push(r);
    removeAiRuleFrom(m, r.id);
    expect(m.aiRules).toHaveLength(0);
  });
  it("blocks deleting a role that owns a rule, and clears the pointer when forced", () => {
    const m = withRules([rule({ ownerRoleId: "r-ai-lead" })]);
    expect(roleReferences(m, "r-ai-lead").some((x) => x.kind === "AI data rule")).toBe(true);
    removeRoleFrom(m, "r-ai-lead");
    expect(m.aiRules[0]!.ownerRoleId).toBeNull();
  });
  it("unlinks a deleted system but keeps the rule", () => {
    const m = withRules([rule({ systemId: "s-crm" })]);
    removeSystemFrom(m, "s-crm");
    expect(m.aiRules).toHaveLength(1);
    expect(m.aiRules[0]!.systemId).toBeNull();
  });
});

describe("AI data rules: saved models", () => {
  it("gives an old demo save the demo rules, measure and control and keeps its edits", () => {
    const old = clone(createSeed()) as Partial<ModelState>;
    delete old.aiRules;
    old.kpis = old.kpis!.filter((k) => k.id !== AI_KPI.id);
    old.controls = old.controls!.filter((c) => c.id !== AI_CONTROL.id);
    old.orgName = "Halvard Edited";
    const up = upgradeModel(old as ModelState);
    expect(up.aiRules.map((r) => r.id)).toEqual(AI_RULES.map((r) => r.id));
    expect(up.kpis.some((k) => k.id === AI_KPI.id)).toBe(true);
    expect(up.controls.some((c) => c.id === AI_CONTROL.id)).toBe(true);
    expect(up.orgName).toBe("Halvard Edited");
  });
  it("gives an own save an empty list and never demo rules", () => {
    const old = clone(createBlankModel()) as Partial<ModelState>;
    delete old.aiRules;
    const up = upgradeModel(old as ModelState);
    expect(up.aiRules).toEqual([]);
    expect(up.kpis.some((k) => k.id === AI_KPI.id)).toBe(false);
    const older = { ...clone(createBlankModel()), schemaVersion: "govos/2.0" } as Partial<ModelState>;
    delete older.aiRules;
    expect(upgradeModel(older as ModelState).aiRules).toEqual([]);
  });
  it("leaves a model that already has rules untouched, including an emptied list", () => {
    const cur = createSeed();
    expect(upgradeModel(cur)).toBe(cur);
    const emptied = createSeed(); emptied.aiRules = [];
    expect(upgradeModel(emptied).aiRules).toEqual([]);
  });
  it("upgrades an old-schema demo save with the rules", () => {
    const old = { ...clone(createSeed()), schemaVersion: "govos/2.2" } as Partial<ModelState>;
    delete old.aiRules;
    expect(upgradeModel(old as ModelState).aiRules.length).toBeGreaterThan(0);
  });
  it("points the review control at a remaining role and process if the demo ones were removed", () => {
    const old = clone(createSeed()) as Partial<ModelState>;
    delete old.aiRules;
    old.kpis = old.kpis!.filter((k) => k.id !== AI_KPI.id);
    old.controls = old.controls!.filter((c) => c.id !== AI_CONTROL.id);
    old.roles = old.roles!.filter((r) => r.id !== "r-ai-lead");
    old.processes = old.processes!.filter((p) => p.id !== "p-ai-data");
    const up = upgradeModel(old as ModelState);
    const c = up.controls.find((x) => x.id === AI_CONTROL.id)!;
    expect(c).toBeDefined();
    expect(up.roles.some((r) => r.id === c.ownerRoleId)).toBe(true);
    expect(up.processes.some((p) => p.id === c.linkedProcessId)).toBe(true);
    expect(c.ownerRoleId).not.toBe("r-ai-lead");
    expect(c.linkedProcessId).not.toBe("p-ai-data");
  });
  it("coerces a missing or null aiRules list on an own save", () => {
    const cur = { ...clone(createBlankModel()), aiRules: null } as unknown as ModelState;
    expect(upgradeModel(cur).aiRules).toEqual([]);
    const older = { ...clone(createBlankModel()), schemaVersion: "govos/2.0", aiRules: null } as unknown as ModelState;
    const up = upgradeModel(older);
    expect(up.aiRules).toEqual([]);
    expect(up.kpis.some((k) => k.id === AI_KPI.id)).toBe(false);
  });
});

describe("AI data rules: Review auto-fix and import", () => {
  it("lets Apply all simple fixes resolve personal data, logging and review gaps", () => {
    const old = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    const m = withRules([
      rule({ id: "a", sensitivity: "Personal data", permission: "Allowed", conditions: "Remove names first" }),
      rule({ id: "b", sensitivity: "Confidential", conditions: "Order totals only", logged: false }),
      rule({ id: "c", reviewed: old }),
    ]);
    expect(kinds(m).sort()).toEqual(["logging", "personal_allowed", "review"]);
    const fixed = applyAllAutoFixes(m);
    expect(kinds(fixed)).toEqual([]);
    expect(fixed.aiRules.find((r) => r.id === "a")!.permission).toBe("Allowed if anonymised");
    expect(fixed.aiRules.find((r) => r.id === "b")!.logged).toBe(true);
    expect(fixed.aiRules.find((r) => r.id === "c")!.reviewed).toBe(today());
    expect(findWeaknesses(m).some((w) => w.autoFix?.kind === "fixAiRule")).toBe(true);
  });
  it("imports new source names, keeps names with commas, and skips duplicates and a CSV header", () => {
    const m = withRules([rule({ source: "CRM customer records" })]);
    expect(importAiSources(m, "Shared mailboxes (sales, orders, support)\nCRM customer records\n")).toBe(1);
    expect(m.aiRules.map((r) => r.source)).toEqual(["CRM customer records", "Shared mailboxes (sales, orders, support)"]);
    expect(importAiSources(m, "Source,Owner\n\"Supplier contracts\",Legal\nCRM customer records,Existing\n")).toBe(1);
    expect(m.aiRules.at(-1)!.source).toBe("Supplier contracts");
    expect(importAiSources(m, "supplier contracts\n")).toBe(0);
  });
});

describe("AI data rules: placement", () => {
  it("has an intro, glossary entries, and sits with the operating-model pages", () => {
    expect(PAGE_GUIDE["/ai-rules"]).toBeDefined();
    const ids = new Set(GLOSSARY.map((g) => g.id));
    for (const id of ["ai-data-rule", "ai-permission", "sensitivity", "personal-data", "anonymised", "approved-ai-tools", "prompt-log"]) expect(ids.has(id), id).toBe(true);
    expect(featureForPath("/ai-rules")).toBe("operating-model");
    expect(canUse("free", "operating-model")).toBe(true);
    expect(canUseOnPlan("free", "operating-model", true)).toBe(false);
    expect(canUseOnPlan("pro", "operating-model", true)).toBe(true);
    expect(canUseOnPlan("demo", "operating-model", true)).toBe(true);
  });
  it("keeps sector-specific wording out of the seed", () => {
    const text = JSON.stringify(AI_RULES);
    expect(new RegExp(["ban" + "k", "bc" + "bs", "financial" + " services", "da" + "ma", "dm" + "bok", "cd" + "mp"].join("|"), "i").test(text)).toBe(false);
  });
});

describe("ruleNeedsDetails (matrix toast nudge)", () => {
  const m = createSeed();
  const base = (o: Partial<AiRule>): AiRule => ({ ...newAiRule(), source: "X", tools: "Assistant", conditions: "", ...o });
  it("nudges for personal data on internal tools with blank conditions", () => {
    expect(ruleNeedsDetails(m, base({ sensitivity: "Personal data", permission: "Internal AI tools only" }))).toBe(true);
  });
  it("nudges for anonymised use with blank conditions, and for blank tools", () => {
    expect(ruleNeedsDetails(m, base({ sensitivity: "Internal", permission: "Allowed if anonymised" }))).toBe(true);
    expect(ruleNeedsDetails(m, base({ sensitivity: "Internal", permission: "Internal AI tools only", tools: "" }))).toBe(true);
  });
  it("does not nudge when conditions are written or not needed", () => {
    expect(ruleNeedsDetails(m, base({ sensitivity: "Personal data", permission: "Internal AI tools only", conditions: "Names removed" }))).toBe(false);
    expect(ruleNeedsDetails(m, base({ sensitivity: "Confidential", permission: "Internal AI tools only", conditions: "Order totals only" }))).toBe(false);
    expect(ruleNeedsDetails(m, base({ sensitivity: "Confidential", permission: "Internal AI tools only" }))).toBe(true);
    expect(ruleNeedsDetails(m, base({ sensitivity: "Personal data", permission: "Not allowed", tools: "" }))).toBe(false);
  });

  it("keeps multi-line conditions on one table row in the blueprint", () => {
    const m = createSeed();
    m.aiRules = [rule({ source: "Shared mailboxes", conditions: "Remove names first.\nA person checks every output.\r\n\r\nNo | pipes" })];
    const sec = buildBlueprint(m).sections.find((s) => s.title.startsWith("15."))!;
    const row = sec.md.split("\n").find((l) => l.includes("Shared mailboxes"))!;
    expect(row).toContain("Remove names first. A person checks every output. No / pipes");
    expect(sec.md.split("\n").filter((l) => l.startsWith("|")).length).toBe(3);
  });
  it("suggests a sensitivity from a system's classification and never guesses personal data", () => {
    expect(sensitivityForClassification("Public")).toBe("Public");
    expect(sensitivityForClassification("Internal")).toBe("Internal");
    expect(sensitivityForClassification("Confidential")).toBe("Confidential");
    expect(sensitivityForClassification("Restricted")).toBe("Confidential");
  });
});
