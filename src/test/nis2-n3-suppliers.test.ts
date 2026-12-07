import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { regulatoryRisk } from "@/domain/engine/pack";
import { formatSuppliers, nis2Overview, nis2Suppliers, nis2SystemGaps, parseSuppliers, supplierGaps, supplierReview } from "@/domain/engine/nis2";
import { registerGapCounts, registerSummary } from "@/domain/engine/register-gaps";
import { exportSystemsCsv } from "@/domain/engine/sheet-export";
import { applyRegister, applyRegisterUpdates, previewRegister } from "@/domain/engine/register-import";
import type { DataSystem } from "@/domain/types";

const NOW = Date.parse("2026-12-07T12:00:00");
const YES = { nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes" } as const;
const sys = (over: Partial<DataSystem>): DataSystem => ({ id: "s", name: "S", layer: "Source", tech: "", custodianRoleId: "r1", recoveryTested: true, classification: "Internal", nis2Status: "may-be-in-scope", ...YES, ...over });
const row = (m: ReturnType<typeof createSeed>) => regulatoryRisk(m, Date.now()).find((r) => r.area === "Resilience (NIS2)")!;

describe("NIS2 N3: critical suppliers", () => {
  it("a review counts for 12 months; none or older is a gap, only for systems possibly in scope", () => {
    expect(supplierReview({ name: "A", securityReviewedOn: "2026-06-01" }, NOW)).toBe("reviewed");
    expect(supplierReview({ name: "A", securityReviewedOn: "2025-11-01" }, NOW)).toBe("old");
    expect(supplierReview({ name: "A" }, NOW)).toBe("never");
    expect(supplierGaps(sys({ suppliers: [{ name: "SAP SE", securityReviewedOn: "2026-06-01" }] }), NOW)).toEqual([]);
    expect(supplierGaps(sys({ suppliers: [{ name: "SAP SE" }, { name: "Infor", securityReviewedOn: "2025-01-01" }] }), NOW)).toEqual(["SAP SE: security not reviewed", "Infor: security review older than 12 months"]);
    expect(supplierGaps(sys({ nis2Status: "out-of-scope", suppliers: [{ name: "SAP SE" }] }), NOW)).toEqual([]);
    expect(supplierGaps(sys({ suppliers: [{ name: "  " }] }), NOW)).toEqual([]);
  });
  it("an unreviewed supplier is one of the system's gaps and turns the light amber, not red", () => {
    const s = sys({ suppliers: [{ name: "SAP SE" }] });
    expect(nis2SystemGaps(s, NOW)).toEqual(["SAP SE: security not reviewed"]);
    const m = createBlankModel();
    m.systems = [s];
    const o = nis2Overview(m, NOW);
    expect([o.light, o.suppliersToReview, o.systemsWithGaps]).toEqual(["amber", 1, 1]);
    expect(o.what).toBe("Supplier security not reviewed in the last 12 months: S (SAP SE: security not reviewed).");
    m.systems = [sys({ suppliers: [{ name: "SAP SE", securityReviewedOn: "2026-10-01" }] })];
    expect(nis2Overview(m, NOW).light).toBe("green");
  });
  it("lists each supplier once, with the systems it serves", () => {
    const m = createBlankModel();
    m.systems = [sys({ id: "a", name: "ERP", suppliers: [{ name: "Microsoft", securityReviewedOn: "2026-10-01" }] }), sys({ id: "b", name: "DWH", suppliers: [{ name: "microsoft" }] })];
    expect(nis2Suppliers(m, NOW)).toEqual([{ name: "Microsoft", systems: ["ERP", "DWH"], state: "never", reviewedOn: "" }]);
  });
  it("shows in the registers summary row, built from the same function as the pack", () => {
    const m = createSeed();
    const r = registerSummary(m).find((x) => x.register === "NIS2 systems and suppliers")!;
    const o = nis2Overview(m);
    expect([r.entries, r.openGaps]).toEqual([o.inScope, o.systemsWithGaps]);
    expect(r.headline).toContain("supplier");
    expect(row(m).what).toContain("Supplier security not reviewed in the last 12 months");
    expect(registerGapCounts(m).incidents).toBe(0);
  });
  it("Halvard: ERP clean, warehouse supplier reviewed 14 months ago, plant integrator never reviewed; health unchanged at 39", () => {
    const m = createSeed();
    const gaps = Object.fromEntries(m.systems.filter((s) => s.nis2Status === "may-be-in-scope").map((s) => [s.id, supplierGaps(s)]));
    expect(gaps).toEqual({ "s-erp": [], "s-wms": ["Manhattan Associates: security review older than 12 months"], "s-mes": ["Plant automation integrator: security not reviewed"] });
    expect(healthScore(findWeaknesses(m))).toBe(39);
  });
  it("Nordvik stays green: every supplier reviewed within a year", () => {
    const m = buildNordvik(createBlankModel());
    expect(nis2Suppliers(m).length).toBeGreaterThan(0);
    expect(nis2Suppliers(m).every((x) => x.state === "reviewed")).toBe(true);
    expect(row(m).light).toBe("green");
    expect(registerSummary(m).find((x) => x.register === "NIS2 systems and suppliers")!.openGaps).toBe(0);
  });
  it("an empty model shows no suppliers and no numbers", () => {
    const m = createBlankModel();
    const r = registerSummary(m).find((x) => x.register === "NIS2 systems and suppliers")!;
    expect([r.entries, r.openGaps, r.headline]).toEqual([0, 0, "No system is marked as possibly in NIS2 scope"]);
  });
  it("a saved demo from before suppliers picks up the seeded ones", () => {
    const old = createSeed();
    for (const s of old.systems) delete s.suppliers;
    const up = upgradeModel(old);
    expect(up.systems.find((s) => s.id === "s-erp")!.suppliers).toEqual([{ name: "SAP SE", securityReviewedOn: expect.any(String) }]);
  });
});

describe("NIS2 N3: spreadsheet", () => {
  it("writes and reads the supplier cell", () => {
    expect(formatSuppliers([{ name: "SAP SE", securityReviewedOn: "2026-03-01" }, { name: "Integrator" }])).toBe("SAP SE | 2026-03-01; Integrator");
    const p = parseSuppliers("SAP SE | 2026-03-01; Integrator; Bad | soon", (v) => (/^\d{4}-/.test(v) ? v : null));
    expect(p.suppliers).toEqual([{ name: "SAP SE", securityReviewedOn: "2026-03-01" }, { name: "Integrator" }, { name: "Bad" }]);
    expect(p.warnings).toHaveLength(1);
  });
  it("round-trips through the systems export, and an update can change the review date", () => {
    const m = createSeed();
    const csv = exportSystemsCsv(m);
    expect(csv.split("\n")[0]).toContain("Suppliers");
    expect(csv).toContain("SAP SE | ");
    const blank = createBlankModel();
    applyRegister(blank, previewRegister(blank, "systems", "Name,NIS2,Suppliers\nPlant MES,May be in scope,Integrator | 2026-03-02; Vendor\n"));
    expect(blank.systems[0]!.suppliers).toEqual([{ name: "Integrator", securityReviewedOn: "2026-03-02" }, { name: "Vendor" }]);
    const p = previewRegister(blank, "systems", "Name,Suppliers\nPlant MES,Integrator | 2026-11-30; Vendor\n", { update: true });
    expect(p.updates[0]!.changes.map((c) => c.column)).toEqual(["Suppliers"]);
    applyRegisterUpdates(blank, p);
    expect(blank.systems[0]!.suppliers![0]!.securityReviewedOn).toBe("2026-11-30");
  });
});
