import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { attributeSummary, attributesWithoutWinner, formatAttributes, parseAttributes, registerWeaknesses } from "@/domain/engine/registers";
import { exportMasterCsv } from "@/domain/engine/sheet-export";
import { applyRegisterUpdates, previewRegister } from "@/domain/engine/register-import";
import { sameValue } from "@/domain/engine/update-plan";
import type { ModelState } from "@/domain/types";

const sysName = (m: ModelState) => (id: string) => m.systems.find((s) => s.id === id)?.name ?? id;
const sysId = (m: ModelState) => (n: string) => m.systems.find((s) => s.name.toLowerCase() === n.toLowerCase())?.id ?? null;

describe("night round B7: key attributes and survivorship per attribute", () => {
  it("Halvard lists key attributes with a winning system for the customer, supplier and material", () => {
    const m = createSeed();
    for (const id of ["me-customer", "me-supplier", "me-material"]) {
      const e = m.masterEntities!.find((x) => x.id === id)!;
      expect(attributeSummary(e).total).toBeGreaterThanOrEqual(4);
      expect(attributesWithoutWinner(e)).toEqual([]);
      expect(e.completePct).toBeGreaterThan(0);
    }
    expect(m.masterEntities!.find((x) => x.id === "me-plant")!.attributes).toBeUndefined();
  });
  it("Nordvik has every attribute settled and no master data finding", () => {
    const m = buildNordvik(createBlankModel());
    for (const e of m.masterEntities!) expect(attributesWithoutWinner(e)).toEqual([]);
    expect(registerWeaknesses(m).filter((w) => w.category === "Master data")).toEqual([]);
  });
  it("an attribute meant to come from a named system that is not named is a finding", () => {
    const m = createSeed();
    const e = m.masterEntities!.find((x) => x.id === "me-supplier")!;
    e.attributes![3]!.winnerSystemId = null;
    const f = registerWeaknesses(m).find((w) => w.title.includes("key attribute"));
    expect(f?.title).toBe('1 key attribute of "Supplier" has no winning system');
    expect(f?.severity).toBe("medium");
  });
  it("the spreadsheet cell round-trips", () => {
    const m = createSeed();
    const e = m.masterEntities!.find((x) => x.id === "me-customer")!;
    const cell = formatAttributes(e, sysName(m));
    expect(cell).toContain("Delivery address | Most recent value | required");
    const back = parseAttributes(cell, sysId(m));
    expect(back.warnings).toEqual([]);
    expect(back.attributes).toEqual(e.attributes);
  });
  it("an unknown system is reported and left without a winner", () => {
    const m = createSeed();
    const p = parseAttributes("VAT number | Nowhere system | required", sysId(m));
    expect(p.attributes[0]).toMatchObject({ name: "VAT number", rule: "source-priority", winnerSystemId: null, required: true });
    expect(p.warnings[0]).toContain("Nowhere system");
  });
  it("the master data export carries the new columns and updates in place", () => {
    const m = createSeed();
    const csv = exportMasterCsv(m);
    expect(csv.split("\r\n")[0] ?? csv.split("\n")[0]).toContain("Key attributes,Complete %,Steward queue");
    expect(previewRegister(m, "master", csv, { update: true }).updates).toEqual([]);
    const changed = csv.replace("Delivery address | Most recent value", "Delivery address | Steward decides");
    const p = previewRegister(m, "master", changed, { update: true });
    expect(p.updates.length).toBe(1);
    applyRegisterUpdates(m, p);
    expect(m.masterEntities!.find((x) => x.id === "me-customer")!.attributes!.find((a) => a.name === "Delivery address")!.rule).toBe("steward");
  });
  it("lists of records compare in full", () => {
    expect(sameValue([{ name: "a", rule: "x" }], [{ name: "a", rule: "y" }])).toBe(false);
    expect(sameValue(["b", "a"], ["a", "b"])).toBe(true);
  });
});
