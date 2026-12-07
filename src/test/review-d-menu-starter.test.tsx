import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { setupDone } from "@/domain/engine/fresh";
import { applyStarterLandscape, starterLandscapeGaps } from "@/domain/engine/starter-landscape";
import { findWeaknesses } from "@/domain/engine/validation";

const own = () => ({ ...createBlankModel(), kind: "own" as const });

describe("review D: the output pages on an empty model", () => {
  it("the demo and the finished example always show the full menu", () => {
    expect(setupDone(createSeed())).toBe(true);
    expect(setupDone(buildNordvik(createBlankModel()))).toBe(true);
  });
  it("an own model is 'ready' only after a system and a named person", () => {
    const m = own();
    expect(setupDone(m)).toBe(false);
    applyStarterLandscape(m);
    expect(setupDone(m)).toBe(false);
    m.roles[0]!.holder = "A. Person";
    expect(setupDone(m)).toBe(true);
  });
  it("the sidebar keeps all four pages and groups them as Outputs with a hint until ready", () => {
    const s = readFileSync("src/components/gov/AppShell.tsx", "utf8");
    expect(s).toContain('ready ? "Committee" : "Outputs"');
    expect(s).toContain('data-testid="outputs-hint"');
    expect(s).toContain("Ready after setup");
    expect(s).toMatch(/\[\.\.\.COMMITTEE, \.\.\.DATA\.filter\(\(f\) => f\.to === "\/ai-rules"\)\]/);
    for (const to of ["/validate", "/pack", "/report", "/ai-rules"]) expect(s).toContain(`to: "${to}"`);
  });
});

describe("review D: one-click manufacturing starter", () => {
  it("adds ERP, MES, PLM and WMS and master data for Material, Supplier, Customer, Bill of materials and Order", () => {
    const m = own();
    expect(starterLandscapeGaps(m)).toEqual({ systems: ["ERP", "MES (production)", "PLM (product data)", "WMS (warehouse)"], master: ["Material", "Supplier", "Customer", "Bill of materials", "Order"] });
    expect(applyStarterLandscape(m)).toEqual({ systems: 4, master: 5 });
    expect(m.systems.map((s) => s.kind)).toEqual(["erp", "custom", "custom", "wms"]);
    expect(m.masterEntities!.map((e) => e.name)).toEqual(["Material", "Supplier", "Customer", "Bill of materials", "Order"]);
    const plm = m.systems.find((s) => /PLM/.test(s.name))!;
    expect(m.masterEntities!.find((e) => e.name === "Bill of materials")!.systemOfRecordId).toBe(plm.id);
    expect(m.systems.every((s) => s.custodianRoleId === null && s.nis2Status === "not-assessed")).toBe(true);
  });
  it("is safe to run twice and skips what is already there", () => {
    const m = own();
    applyStarterLandscape(m);
    expect(applyStarterLandscape(m)).toEqual({ systems: 0, master: 0 });
    expect(m.systems).toHaveLength(4);
    const g = starterLandscapeGaps(createSeed());
    for (const n of ["ERP", "MES (production)", "WMS (warehouse)"]) expect(g.systems).not.toContain(n);
    expect(g.master).not.toContain("Customer");
  });
  it("leaves placeholders open for the user: they show as findings, not as green", () => {
    const m = own();
    const before = findWeaknesses(m).length;
    applyStarterLandscape(m);
    expect(findWeaknesses(m).length).toBeGreaterThanOrEqual(before);
  });
  it("is offered in the first steps card", () => {
    const s = readFileSync("src/components/gov/StartHere.tsx", "utf8");
    expect(s).toContain('data-testid="starter-landscape"');
    expect(s).toContain("applyStarterLandscape(x)");
  });
});
