import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { createBlankModel } from "@/domain/engine/from-answers";
import { buildNordvik } from "@/domain/examples/nordvik";
import { AI_RULES } from "@/domain/seed-ai-rules";
import { aiRuleGaps, aiRulesForCde, linkedCdeIds, newAiRule, normalizeAiModel, removeCdeLinksFromAiRules } from "@/domain/engine/ai-rules";
import { RACI_MEANING, raciAssignments } from "@/domain/engine/raci";
import { findWeaknesses } from "@/domain/engine/validation";
import type { AiRule, ModelState } from "@/domain/types";

const rule = (patch: Partial<AiRule>): AiRule => ({ ...newAiRule(), id: "x", source: "Test source", ownerRoleId: "r-hodg", sensitivity: "Internal", permission: "Internal AI tools only", tools: "Tool A", logged: true, conditions: "Totals only", reviewed: new Date().toISOString().slice(0, 10), ...patch });
const withRules = (rules: AiRule[]): ModelState => { const m = createSeed(); m.aiRules = rules; return m; };
const kinds = (m: ModelState) => aiRuleGaps(m).map((g) => g.kind);
const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("AI rules linked to critical data elements", () => {
  it("flags a rule that allows personal or confidential data and links no data element", () => {
    expect(kinds(withRules([rule({ sensitivity: "Personal data", conditions: "Summaries only." })]))).toEqual(["no_cdes"]);
    expect(kinds(withRules([rule({ sensitivity: "Confidential" })]))).toEqual(["no_cdes"]);
    expect(kinds(withRules([rule({ sensitivity: "Personal data", permission: "Allowed if anonymised", conditions: "Remove names first." })]))).toEqual(["no_cdes"]);
  });
  it("does not flag it when a data element is linked, or when the data is not sensitive, or the use is not allowed", () => {
    expect(kinds(withRules([rule({ sensitivity: "Confidential", cdeIds: ["cde-rev"] })]))).toEqual([]);
    expect(kinds(withRules([rule({ sensitivity: "Internal" })]))).toEqual([]);
    expect(kinds(withRules([rule({ sensitivity: "Public" })]))).toEqual([]);
    expect(kinds(withRules([rule({ sensitivity: "Personal data", permission: "Not allowed", tools: "" })]))).toEqual([]);
    expect(kinds(withRules([rule({ sensitivity: "Personal data", permission: null, tools: "" })]))).toEqual(["decision"]);
  });
  it("treats a link to a data element that no longer exists as no link", () => {
    const m = withRules([rule({ sensitivity: "Confidential", cdeIds: ["cde-gone"] })]);
    expect(linkedCdeIds(m, m.aiRules[0]!)).toEqual([]);
    expect(kinds(m)).toEqual(["no_cdes"]);
    const g = aiRuleGaps(m)[0]!;
    expect(g.action).toEqual({ kind: "edit" });
    expect(g.fix).toContain("Catalogue");
  });
  it("lists the AI rules that apply to a data element, and the Review list picks the gap up", () => {
    const m = createSeed();
    expect(aiRulesForCde(m, "cde-cust-id").map((r) => r.id).sort()).toEqual(["air-crm", "air-customer-files", "air-mailboxes"]);
    expect(aiRulesForCde(m, "cde-rev").map((r) => r.id)).toEqual(["air-orders"]);
    expect(aiRulesForCde(m, "cde-gl")).toEqual([]);
    const w = findWeaknesses(m).filter((x) => x.category === "AI data rules" && x.title.includes("no critical data elements linked"));
    expect(w.length).toBeGreaterThan(0);
    expect(w.every((x) => x.link.to === "/ai-rules")).toBe(true);
  });
  it("removes a deleted data element from every rule that names it", () => {
    const m = createSeed();
    removeCdeLinksFromAiRules(m, "cde-cust-id");
    expect(aiRulesForCde(m, "cde-cust-id")).toEqual([]);
    expect(m.aiRules.find((r) => r.id === "air-crm")!.cdeIds).toEqual(["cde-cust-acct", "cde-seg", "cde-tier"]);
    removeCdeLinksFromAiRules(m, "cde-not-there");
    expect(m.aiRules.find((r) => r.id === "air-crm")!.cdeIds).toEqual(["cde-cust-acct", "cde-seg", "cde-tier"]);
  });
  it("drops stale links when a saved or imported model is loaded", () => {
    const m = createSeed();
    m.aiRules = m.aiRules.map((r) => (r.id === "air-orders" ? { ...r, cdeIds: ["cde-order", "cde-deleted"] } : r));
    const n = normalizeAiModel(m);
    expect(n).not.toBe(m);
    expect(n.aiRules.find((r) => r.id === "air-orders")!.cdeIds).toEqual(["cde-order"]);
    expect(normalizeAiModel(n)).toBe(n);
  });
  it("gives saved rules from before this change the demo links (demo) or an empty list (own model)", () => {
    const demo = createSeed();
    demo.aiRules = demo.aiRules.map((r) => { const { cdeIds: _c, ...rest } = r; return rest as AiRule; });
    const d = normalizeAiModel(demo);
    expect(d.aiRules.find((r) => r.id === "air-crm")!.cdeIds).toEqual(AI_RULES.find((r) => r.id === "air-crm")!.cdeIds);
    const own = { ...createSeed(), kind: "own" as const };
    own.aiRules = own.aiRules.map((r) => { const { cdeIds: _c, ...rest } = r; return rest as AiRule; });
    expect(normalizeAiModel(own).aiRules.every((r) => (r.cdeIds ?? []).length === 0)).toBe(true);
  });
});

describe("Halvard demo AI rule links", () => {
  const m = createSeed();
  it("every link points at a data element that exists in the catalogue", () => {
    for (const r of m.aiRules) for (const id of r.cdeIds ?? []) expect(m.cdes.some((c) => c.id === id), `${r.id} -> ${id}`).toBe(true);
  });
  it("only Meeting recordings is left without a link on purpose, so the new Review check has something to show", () => {
    const missing = aiRuleGaps(m).filter((g) => g.kind === "no_cdes").map((g) => g.ruleId ?? g.source);
    expect(missing).toHaveLength(1);
    const meet = m.aiRules.find((r) => r.id === "air-meetings")!;
    expect(meet.sensitivity).toBe("Personal data");
    expect(meet.permission).toBe("Allowed");
    expect(meet.cdeIds).toEqual([]);
    // Employee records allow nothing yet, so a missing link is not a gap there.
    expect(m.aiRules.find((r) => r.id === "air-hr")!.permission).toBeNull();
  });
  it("every demo rule that is not Meeting recordings and allows sensitive data names at least one element", () => {
    for (const r of m.aiRules) {
      if (r.id === "air-meetings") continue;
      if (r.permission && r.permission !== "Not allowed" && (r.sensitivity === "Personal data" || r.sensitivity === "Confidential")) expect(linkedCdeIds(m, r).length, r.id).toBeGreaterThan(0);
    }
  });
});

describe("Nordvik completed example and AI rule links", () => {
  const n = buildNordvik(createBlankModel());
  it("links every rule to data elements that exist and has no AI gap", () => {
    for (const r of n.aiRules) {
      expect(linkedCdeIds(n, r).length, r.id).toBeGreaterThan(0);
      expect(r.cdeIds).toEqual(linkedCdeIds(n, r));
    }
    expect(aiRuleGaps(n)).toEqual([]);
  });
  it("stays at zero weaknesses and survives loading", () => {
    expect(findWeaknesses(n)).toEqual([]);
    expect(normalizeAiModel(n)).toBe(n);
  });
});

describe("per-process responsibility view", () => {
  const m = createSeed();
  it("lists A first, then R, C, I, with reasons that name the body, domain and holder", () => {
    const pid = m.processes[0]!.id;
    const list = raciAssignments(m, pid);
    const order = list.map((a) => a.value);
    expect([...order].sort((a, b) => "ARCI".indexOf(a) - "ARCI".indexOf(b))).toEqual(order);
    const assigned = Object.values(m.raci[pid] ?? {}).filter(Boolean).length;
    expect(list.length).toBeLessThanOrEqual(assigned);
    for (const a of list) {
      expect(a.reasons[0]).toBe(RACI_MEANING[a.value]);
      expect(a.reasons.some((x) => /^(Held by|Person not named yet|Vacant)/.test(x))).toBe(true);
    }
  });
  it("does not change the matrix data and leaves unknown roles out", () => {
    const x = structuredClone(m);
    const pid = x.processes[0]!.id;
    x.raci[pid] = { ...(x.raci[pid] ?? {}), "r-gone": "R" };
    const before = JSON.stringify(x.raci);
    expect(raciAssignments(x, pid).some((a) => a.roleId === "r-gone")).toBe(false);
    expect(JSON.stringify(x.raci)).toBe(before);
    expect(raciAssignments(x, "p-unknown")).toEqual([]);
  });
  it("warns about a vacant R and about more than one A", () => {
    const x = createBlankModel();
    const base = createSeed();
    x.roles = structuredClone(base.roles);
    x.bodies = structuredClone(base.bodies);
    x.processes = [{ ...base.processes[0]!, id: "p-t" }];
    const vacant = x.roles.find((r) => !r.holder)!;
    const filled = x.roles.filter((r) => r.holder);
    x.raci = { "p-t": { [vacant.id]: "R", [filled[0]!.id]: "A", [filled[1]!.id]: "A" } };
    const list = raciAssignments(x, "p-t");
    expect(list.find((a) => a.roleId === vacant.id)!.warning).toMatch(/Nobody holds/);
    expect(list.filter((a) => a.value === "A").every((a) => /several roles marked A/.test(a.warning ?? ""))).toBe(true);
  });
  it("the page defaults to the per-process view, keeps the table, and has an honest empty state", () => {
    const s = src("routes/design.tsx");
    expect(s).toContain('useState<"process" | "table">("process")');
    expect(s).toContain("All roles table");
    expect(s).toContain("No governance processes yet");
    expect(s).toContain("aria-label={`Add a role to ${p.name}`}");
  });
});
