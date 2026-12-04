import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { createBlankModel, createSeed } from "@/domain/seed";
import { findWeaknesses } from "@/domain/engine/validation";
import type { DataElement } from "@/domain/types";

const sheet = "Name,Domain,Owner,Steward\nScrap Qty,Manufacturing,Plant Director,Quality Lead\nYield,Manufacturing,plant director,\nPallet Id,Logistics,Logistics Manager,Quality Lead\nNo owner here,Sales,,\n";

describe("round 11c: create missing roles, only when asked", () => {
  it("lists the unmatched names once each, most used first, with their rows", () => {
    const p = previewSheet(createBlankModel(), "cdes", sheet, "Sales");
    expect(p.newRoles.map((r) => [r.name, r.rows])).toEqual([["Plant Director", [2, 3]], ["Quality Lead", [2, 4]], ["Logistics Manager", [4]]]);
    expect(p.newRoles[0]!.domain).toBe("Operations");
  });
  it("off by default: nothing is created and owners stay empty", () => {
    const m = createBlankModel(); const roles = m.roles.length;
    const r = applySheet(m, previewSheet(m, "cdes", sheet, "Sales"));
    expect(r).toEqual({ added: 4, roles: 0, updated: 0 });
    expect(m.roles.length).toBe(roles);
    expect(m.cdes.every((c) => c.ownerRoleId === null)).toBe(true);
  });
  it("opted in: one role per name, assigned as owner and steward, with no person yet and no vacancy finding", () => {
    const m = createSeed(); const roles = m.roles.length; const now = Date.now();
    const p = previewSheet(m, "cdes", sheet, "Sales");
    const r = applySheet(m, p, { createRoles: true });
    expect(r).toEqual({ added: 4, roles: 3, updated: 0 });
    const created = m.roles.slice(roles);
    expect(created.map((x) => x.name)).toEqual(["Plant Director", "Quality Lead", "Logistics Manager"]);
    expect(created.every((x) => x.holder === null && x.template === true && x.bodyId)).toBe(true);
    const byName = (n: string) => m.cdes.find((c) => c.name === n) as DataElement;
    expect(byName("Scrap Qty").ownerRoleId).toBe(created[0]!.id);
    expect(byName("Yield").ownerRoleId).toBe(created[0]!.id);
    expect(byName("Scrap Qty").stewardRoleId).toBe(created[1]!.id);
    expect(byName("No owner here").ownerRoleId).toBeNull();
    const ws = findWeaknesses(m, now);
    expect(ws.some((w) => w.title === 'CDE "Scrap Qty" has no accountable owner')).toBe(false);
    expect(ws.some((w) => w.title === 'CDE "No owner here" has no accountable owner')).toBe(true);
    // the preview itself is not changed by applying
    expect((p.items as DataElement[]).every((c) => c.ownerRoleId === null)).toBe(true);
  });
  it("the page asks first", () => {
    const src = readFileSync("src/routes/import.tsx", "utf8");
    expect(src).toContain('useState(false)');
    expect(src).toContain('data-testid="import-create-roles"');
    expect(src).toContain("applySheet(x, preview, { createRoles, update })");
  });
});
