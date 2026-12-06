import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cleanup, render, screen } from "@testing-library/react";
import { RecordSheet } from "@/components/gov/ReadFirst";
import { createBlankModel } from "@/domain/seed";
import { applyRegister, previewRegister } from "@/domain/engine/register-import";

const src = (f: string) => readFileSync(f, "utf8");

describe("U1: table views edit like the cards", () => {
  it("quality rules and measures tables have an Edit button per row and the same editor", () => {
    const rules = src("src/components/gov/DqRules.tsx");
    expect(rules).toContain("onClick={() => setEditId(r.id)}");
    expect(rules).toContain("{bizFields(r)}</RecordSheet>");
    expect(rules.match(/\{bizFields\(r\)\}/g)?.length).toBe(2);
    const kpis = src("src/routes/configure.tsx");
    expect(kpis).toContain("onClick={() => setEditKpi(k.id)}");
    expect(kpis.match(/\{kpiFields\(k\)\}/g)?.length).toBe(2);
  });
  it("inline cells read as text until hover or focus", () => {
    expect(src("src/styles.css")).toMatch(/\.inline-edit-table :is\(input, button\[role="combobox"\]\) \{\s*border-color: transparent;/);
    expect(src("src/components/gov/DqRules.tsx")).toContain('className="inline-edit-table');
    expect(src("src/routes/configure.tsx")).toContain('className="inline-edit-table');
  });
  it("the shared drawer shows the record's fields", () => {
    render(<RecordSheet open onOpenChange={() => {}} title="Order has a customer" description="Business rule."><span>Field here</span></RecordSheet>);
    expect(screen.getByText("Order has a customer")).toBeTruthy();
    expect(screen.getByText("Field here")).toBeTruthy();
    cleanup();
  });
});

describe("U7: a systems sheet in a new model creates the named owners", () => {
  it("the create-roles box starts ticked when no role has a person yet", () => {
    expect(src("src/components/gov/RegisterImportCard.tsx")).toContain("rolesChoice ?? !m.roles.some((r) => r.holder)");
  });
  it("creates the roles and assigns them", () => {
    const m = createBlankModel();
    const p = previewRegister(m, "systems", "Name,Owner\nSAP,Plant IT Lead\nMES,Quality Lead\n");
    expect(p.newRoles).toEqual(["Plant IT Lead", "Quality Lead"]);
    applyRegister(m, p, { createRoles: true });
    expect(m.systems.map((s) => m.roles.find((r) => r.id === s.custodianRoleId)?.name)).toEqual(["Plant IT Lead", "Quality Lead"]);
  });
});

describe("U8: compact contents below lg", () => {
  it("the blueprint has a jump list shown only below lg", () => {
    const s = src("src/routes/implement.tsx");
    expect(s).toMatch(/<label className="block lg:hidden">/);
    expect(s).toContain('data-testid="bp-jump"');
  });
});
