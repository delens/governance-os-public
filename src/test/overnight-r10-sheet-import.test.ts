import { describe, expect, it } from "vitest";
import { applySheet, mapHeaders, parseTable, previewSheet, toDomain, TEMPLATES } from "@/domain/engine/sheet-import";
import { createBlankModel as emptyModel, createSeed as seedModel } from "@/domain/seed";
import type { DataElement, GlossaryTerm } from "@/domain/types";
import { readFileSync } from "node:fs";

describe("round 10d: spreadsheet import", () => {
  it("parses an Excel paste (tabs), semicolon CSV and quoted commas", () => {
    expect(parseTable("Name\tDefinition\nA\tx, y\n")).toEqual([["Name", "Definition"], ["A", "x, y"]]);
    expect(parseTable("Name;Domain\r\nB;Sales\r\n")).toEqual([["Name", "Domain"], ["B", "Sales"]]);
    expect(parseTable('\uFEFFName,Definition\n"C","Says ""hi"", twice"\n\n')).toEqual([["Name", "Definition"], ["C", 'Says "hi", twice']]);
  });
  it("recognises common header names", () => {
    expect(mapHeaders(["Business Term", "Description", "Data Owner", "Business Domain"])).toEqual({ name: 0, definition: 1, owner: 2, domain: 3 });
    expect(toDomain("Procurement")).toBe("Supply Chain");
    expect(toDomain("manufacturing")).toBe("Operations");
    expect(toDomain("Galaxy")).toBeNull();
  });
  it("imports terms into an empty own model, with honest notes", () => {
    const m = emptyModel();
    const text = "Term,Definition,Domain,Owner,Status\nScrap rate,Share of units scrapped,Manufacturing,Someone,Approved\nScrap rate,dup,,,\nOn-time delivery,,Galaxy,,Approved\n,orphan,,,\n";
    const p = previewSheet(m, "terms", text, "Sales");
    expect(p.items.map((t) => t.name)).toEqual(["Scrap rate", "On-time delivery"]);
    const [a, b] = p.items as GlossaryTerm[];
    expect(a!.domain).toBe("Operations");
    expect(a!.status).toBe("Approved");
    expect(a!.ownerRoleId).toBeNull();
    expect(b!.domain).toBe("Sales");
    expect(b!.status).toBe("Draft");
    expect(p.skipped.map((s) => s.row)).toEqual([3, 5]);
    expect(p.warnings.some((w) => w.message.includes("matches no role"))).toBe(true);
    expect(p.warnings.some((w) => w.message.includes("Galaxy"))).toBe(true);
    const before = m.terms.length;
    expect(applySheet(m, p).added).toBe(2);
    expect(m.terms.length).toBe(before + 2);
  });
  it("matches owners by role name or holder and skips names already in the model", () => {
    const m = seedModel();
    const role = m.roles.find((r) => r.holder)!;
    const existing = m.cdes[0]!.name;
    const text = `Name,Domain,Owner,Certified,Reports\n${existing.toUpperCase()},Sales,,yes,\nNew element,Finance,${role.holder!.toLowerCase()},yes,Board pack; Monthly close\nOther element,IT,${role.name},no,\n`;
    const p = previewSheet(m, "cdes", text, "Operations");
    const items = p.items as DataElement[];
    expect(items.map((c) => c.name)).toEqual(["New element", "Other element"]);
    expect(items[0]!.ownerRoleId).toBe(role.id);
    expect(items[1]!.ownerRoleId).toBe(role.id);
    expect(items[0]!.certified).toBe(true);
    expect(items[0]!.regulatoryReports).toEqual(["Board pack", "Monthly close"]);
    expect(p.skipped).toHaveLength(1);
  });
  it("explains a missing name column and the templates parse cleanly", () => {
    const p = previewSheet(emptyModel(), "terms", "Foo,Bar\n1,2\n", "Sales");
    expect(p.items).toHaveLength(0);
    expect(p.skipped[0]!.reason).toMatch(/No name column/);
    for (const k of ["terms", "cdes"] as const) {
      const t = previewSheet(emptyModel(), k, TEMPLATES[k], "Sales");
      expect(t.items).toHaveLength(1);
      expect(t.skipped).toHaveLength(0);
    }
  });
  it("is reachable from the menu and the Start here next step", () => {
    expect(readFileSync("src/components/gov/AppShell.tsx", "utf8")).toContain('to="/import"');
    const start = readFileSync("src/components/gov/StartHere.tsx", "utf8");
    expect(start).toContain("start-import-link");
    expect(start).toContain("checklist-import-link");
  });
});
