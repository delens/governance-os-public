import { describe, expect, it } from "vitest";
import { applySheet, mapHeaders, previewSheet, TEMPLATES } from "@/domain/engine/sheet-import";
import { glossaryStats } from "@/domain/engine/knowledge";
import { createBlankModel } from "@/domain/seed";
import type { GlossaryTerm } from "@/domain/types";

describe("round 11d: a 'Data elements' column links terms to critical data elements", () => {
  it("is recognised by its usual names, and never mistaken for the name column", () => {
    expect(mapHeaders(["Term", "Definition", "Data elements"])).toMatchObject({ name: 0, elements: 2 });
    expect(mapHeaders(["Name", "CDEs"]).elements).toBe(1);
    expect(mapHeaders(["Critical data element"]).elements).toBeUndefined();
  });
  it("links by name (any case, ; or | separated), skips unknown names with a note, no duplicates", () => {
    const m = createBlankModel();
    applySheet(m, previewSheet(m, "cdes", "Name,Domain\nCustomer Id,Customer\nOrder Value,Sales\n", "Sales"));
    const p = previewSheet(m, "terms", "Name,Definition,Status,Data elements\nActive customer,Bought in 12 months,Approved,customer id; ORDER VALUE | Customer Id\nGhost,Nothing,Draft,Nowhere\n", "Sales");
    const [a, g] = p.items as GlossaryTerm[];
    const id = (n: string) => m.cdes.find((c) => c.name === n)!.id;
    expect(a!.cdeIds).toEqual([id("Customer Id"), id("Order Value")]);
    expect(g!.cdeIds).toEqual([]);
    expect(p.warnings.find((w) => w.row === 3)!.message).toMatch(/"Nowhere" is not in the model.*import the critical data elements first/i);
    applySheet(m, p);
    expect(glossaryStats(m).cdeLinkedPct).toBe(100);
  });
  it("counts toward 'critical data linked to an approved term'", () => {
    const m = createBlankModel();
    applySheet(m, previewSheet(m, "cdes", "Name\nA\nB\n", "Sales"));
    expect(glossaryStats(m).cdeLinkedPct).toBe(0);
    applySheet(m, previewSheet(m, "terms", "Name,Definition,Status,Data elements\nT,Def,Approved,A\n", "Sales"));
    expect(glossaryStats(m).cdeLinkedPct).toBe(50);
    expect(m.terms[0]!.cdeIds).toHaveLength(1);
  });
  it("the terms template has the column", () => {
    expect(TEMPLATES.terms.split("\n")[0]).toContain("Data elements");
  });
});
