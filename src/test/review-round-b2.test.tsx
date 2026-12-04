import { appendFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { createBlankModel } from "../domain/engine/from-answers";
import { buildNordvikExample } from "../domain/examples/nordvik-trace";
import { findWeaknesses, healthScore } from "../domain/engine/validation";
import { registerWeaknesses, newProcessingActivity, hasTransfer } from "../domain/engine/registers";
import { applyRegister, previewRegister } from "../domain/engine/register-import";
import { exportProcessingCsv } from "../domain/engine/sheet-export";

describe("GDPR Article 30 fields", () => {
  it("a new record starts as controller with nothing assumed", () => {
    const a = newProcessingActivity();
    expect(a.role).toBe("controller");
    expect(a.transferSafeguard).toBe("not-set");
    expect(hasTransfer(a)).toBe(false);
  });
  it("flags special categories without an Article 9 condition and transfers without a safeguard", () => {
    const m = createSeed();
    const a = m.processingActivities![0]!;
    a.specialCategories = "Health data";
    a.transfers = "India, IT support";
    const t = registerWeaknesses(m).map((w) => w.title);
    expect(t.some((x) => x.startsWith(`Special category data in "${a.name}"`))).toBe(true);
    expect(t.some((x) => x.startsWith(`Transfer outside the EEA in "${a.name}"`))).toBe(true);
    a.art9Condition = "Art. 9(2)(b)"; a.transferSafeguard = "scc";
    expect(registerWeaknesses(m).some((w) => w.title.includes(a.name) && /Article 9|outside the EEA/.test(w.title))).toBe(false);
  });
  it("a missing controller contact makes the record incomplete", () => {
    const m = createSeed();
    m.processingActivities![0]!.controllerContact = "";
    expect(registerWeaknesses(m).find((w) => w.title.includes("is incomplete"))!.evidence).toContain("controller contact");
  });
  it("the new fields round-trip through the spreadsheet", () => {
    const m = buildNordvikExample(createBlankModel());
    const csv = exportProcessingCsv(m);
    expect(csv).toContain("Article 9 condition");
    const blank = createBlankModel();
    const p = previewRegister(blank, "processing", csv);
    applyRegister(blank, p);
    const emp = blank.processingActivities!.find((x) => x.name.startsWith("Employee"))!;
    expect(emp.specialCategories).toContain("Health");
    expect(emp.art9Condition).toContain("9(2)(b)");
  });
});

describe("register import creates missing owner roles when asked", () => {
  it("assigns the new role to the rows that named it", () => {
    const m = createBlankModel();
    const p = previewRegister(m, "documents", "Title,Kind,Status,Owner\nPlant data policy,policy,draft,Plant Data Lead\n");
    expect(p.newRoles).toEqual(["Plant Data Lead"]);
    const before = m.roles.length;
    applyRegister(m, p, { createRoles: true });
    expect(m.roles.length).toBe(before + 1);
    const role = m.roles.find((r) => r.name === "Plant Data Lead")!;
    expect(role.holder).toBeNull();
    expect(m.documents!.at(-1)!.ownerRoleId).toBe(role.id);
  });
  it("leaves the owner empty when not asked", () => {
    const m = createBlankModel();
    const p = previewRegister(m, "documents", "Title,Kind,Status,Owner\nPlant data policy,policy,draft,Plant Data Lead\n");
    applyRegister(m, p);
    expect(m.roles.some((r) => r.name === "Plant Data Lead")).toBe(false);
    expect(m.documents!.at(-1)!.ownerRoleId ?? null).toBeNull();
  });
});

describe("health after the change", () => {
  it("records the demo numbers; Nordvik stays complete", () => {
    const h = findWeaknesses(createSeed());
    const n = findWeaknesses(buildNordvikExample(createBlankModel()));
    appendFileSync("/tmp/health.txt", `b2 halvard ${healthScore(h)} ${h.length} ${h.filter((w) => w.severity === "critical").length} nordvik ${healthScore(n)} ${n.length}\n`);
    expect(n.length).toBe(0);
  });
});
