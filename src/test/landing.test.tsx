import { describe, expect, it } from "vitest";
import { QUICK_IDS } from "@/domain/diagnostic";
import { isPublicPath } from "@/lib/cloud/paths";
import { featureForPath } from "@/lib/cloud/plans";
import { FRAMEWORKS, DISCLAIMER, refsFor } from "@/domain/frameworks";
import { PAGE_GUIDE } from "@/domain/guide";
import { newAiRule, validateAiRule } from "@/domain/engine/ai-rules";
import { validateIssueDates } from "@/domain/engine/structured";
import { createSeed, createBlankModel, upgradeModel } from "@/domain/seed";

describe("landing and free trial", () => {
  it("treats the site root as the demo overview, not a public marketing page", () => {
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/overview")).toBe(false);
    expect(isPublicPath("/try")).toBe(true);
    expect(featureForPath("/")).toBe("overview");
    expect(featureForPath("/overview")).toBe("overview");
  });

  it("keeps the optional company check to three situations", () => {
    expect(QUICK_IDS).toHaveLength(3);
    expect(QUICK_IDS).toEqual(["d-owner", "d-quality", "d-ethics"]);
  });

  it("has a short explainer on every product module, with references where they belong", () => {
    const required = ["/overview", "/assess", "/missions", "/design", "/configure", "/catalog", "/dq-issues", "/protect", "/ai-rules", "/change", "/roadmap", "/simulate", "/validate", "/implement", "/export", "/glossary"];
    for (const path of required) {
      const g = PAGE_GUIDE[path];
      expect(g, path).toBeDefined();
      expect(g!.purpose.length).toBeGreaterThan(20);
      expect(g!.purpose.length).toBeLessThan(320);
    }
    expect(PAGE_GUIDE["/ai-rules"]!.refs).toEqual(expect.arrayContaining(["ai-act", "gdpr"]));
    expect(PAGE_GUIDE["/catalog"]!.refs).toEqual(expect.arrayContaining(["gdpr", "nis2", "iso-25012"]));
    expect(PAGE_GUIDE["/configure"]!.refs).toEqual(expect.arrayContaining(["iso-25012", "iso-8000"]));
  });
});

describe("framework blurbs", () => {
  it("covers the expected instruments and stays clear of excluded wording", () => {
    for (const id of ["ai-act", "gdpr", "iso-25012", "iso-8000", "iso-42001", "iso-38505", "nis2"]) {
      expect(FRAMEWORKS[id], id).toBeDefined();
      expect(FRAMEWORKS[id]!.href.startsWith("http")).toBe(true);
    }
    const text = JSON.stringify(FRAMEWORKS) + DISCLAIMER + refsFor(["ai-act", "gdpr"]).map((r) => r.blurb).join(" ");
    expect(new RegExp(["ban" + "k", "financial" + " services", "da" + "ma", "dm" + "bok", "cd" + "mp"].join("|"), "i").test(text)).toBe(false);
    expect(DISCLAIMER.toLowerCase()).toContain("not legal advice");
  });
});

describe("AI rule validation", () => {
  it("blocks a new rule that is still blank and allows a complete one", () => {
    const m = createSeed();
    const blank = newAiRule();
    const errors = validateAiRule(m, blank);
    expect(errors.ownerRoleId).toBeTruthy();
    expect(errors.permission).toBeTruthy();
    expect(errors.aiActRisk).toBeTruthy();
    const toolId = m.aiTools![0]!.id;
    const ok = { ...blank, source: "Warehouse photos", ownerRoleId: "r-hodg", sensitivity: "Internal" as const, permission: "Internal AI tools only" as const, purpose: "quality-check" as const, aiActRisk: "minimal" as const, actRole: "deployer" as const, toolIds: [toolId], conditions: "", notes: "", logged: false, reviewed: "2026-11-01" };
    expect(validateAiRule(m, ok)).toEqual({});
  });

  it("rejects personal data marked Allowed, and high-risk use without logging or a named owner", () => {
    const m = createSeed();
    const toolId = m.aiTools![0]!.id;
    const personal = { ...newAiRule(), source: "Employee records", ownerRoleId: "r-hodg", sensitivity: "Personal data" as const, permission: "Allowed" as const, purpose: "staff-qa" as const, aiActRisk: "limited" as const, toolIds: [toolId], conditions: "" };
    const e = validateAiRule(m, personal);
    expect(e.permission).toMatch(/anonymised|internal/i);
    expect(e.conditions).toBeTruthy();
    const high = { ...newAiRule(), source: "Shift planning", ownerRoleId: null, sensitivity: "Internal" as const, permission: "Internal AI tools only" as const, purpose: "automation" as const, aiActRisk: "high-risk" as const, toolIds: [toolId], conditions: "Human review", logged: false };
    const h = validateAiRule(m, high);
    expect(h.logged).toBeTruthy();
    expect(h.ownerRoleId).toBeTruthy();
    const banned = { ...personal, permission: "Internal AI tools only" as const, conditions: "Names removed", aiActRisk: "prohibited" as const };
    expect(validateAiRule(m, banned).permission).toMatch(/not allowed/i);
  });

  it("upgrades an older rule with only a free-text tool list onto the managed list", () => {
    const old = createBlankModel();
    old.aiRules = [{ id: "air-x", source: "Shared mailboxes", systemId: null, ownerRoleId: "r-hodg", sensitivity: "Personal data", permission: "Internal AI tools only", tools: "Halvard Assistant, analytics notebooks", conditions: "A person checks every reply.", logged: true, reviewed: "2026-10-01" }];
    const up = upgradeModel(old);
    expect(up.aiTools?.length).toBeGreaterThan(0);
    expect(up.aiRules[0]!.toolIds?.length).toBe(2);
    expect(up.aiRules[0]!.tools).toMatch(/Halvard Assistant/i);
  });
});

describe("issue date validation", () => {
  it("rejects a due date before the opened date and a future opened date", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");
    expect(validateIssueDates("2026-12-10", "2026-12-12", now).opened).toBeTruthy();
    expect(validateIssueDates("2026-11-01", "2026-10-01", now).slaDue).toBeTruthy();
    expect(validateIssueDates("2026-11-01", "2026-11-10", now)).toEqual({});
  });
});
