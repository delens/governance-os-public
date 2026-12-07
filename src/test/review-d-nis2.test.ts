import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { buildNordvikExample } from "@/domain/examples/nordvik-trace";
import { regulatoryRisk } from "@/domain/engine/pack";
import { nis2Concerns } from "@/domain/engine/registers";
import { exportSystemsCsv } from "@/domain/engine/sheet-export";
import { applyRegister, previewRegister } from "@/domain/engine/register-import";
import type { DataSystem } from "@/domain/types";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const sys = (over: Partial<DataSystem>): DataSystem => ({ id: "s", name: "S", layer: "Source", tech: "", custodianRoleId: "r1", recoveryTested: true, classification: "Internal", nis2Status: "may-be-in-scope", ...over });
const row = (m: ReturnType<typeof createSeed>, now = Date.now()) => regulatoryRisk(m, now).find((r) => r.area === "Resilience (NIS2)")!;

describe("review D: NIS2 concerns", () => {
  it("a system possibly in scope is a concern without an owner, without a restore test, or with a test older than 12 months", () => {
    expect(nis2Concerns(sys({}), NOW)).toEqual([]);
    expect(nis2Concerns(sys({ custodianRoleId: null }), NOW)).toEqual(["no owner"]);
    expect(nis2Concerns(sys({ recoveryTested: false }), NOW)).toEqual(["no tested recovery"]);
    expect(nis2Concerns(sys({ lastRestoreTest: "2025-10-01" }), NOW)).toEqual(["restore test older than 12 months"]);
    expect(nis2Concerns(sys({ lastRestoreTest: "2026-01-15" }), NOW)).toEqual([]);
  });
  it("no date means no date check, and out-of-scope or not-assessed systems have no concerns", () => {
    expect(nis2Concerns(sys({ lastRestoreTest: "" }), NOW)).toEqual([]);
    expect(nis2Concerns(sys({ nis2Status: "out-of-scope", custodianRoleId: null, recoveryTested: false }), NOW)).toEqual([]);
    expect(nis2Concerns(sys({ nis2Status: "not-assessed", custodianRoleId: null }), NOW)).toEqual([]);
  });
  it("the light is red for a concern, amber when only not assessed, green otherwise", () => {
    const m = buildNordvik(createBlankModel());
    expect(row(m).light).toBe("green");
    const wms = m.systems.find((s) => s.id === "s-wms")!;
    wms.custodianRoleId = null;
    expect(row(m).light).toBe("red");
    expect(row(m).what).toContain("Warehouse management (no owner)");
    wms.custodianRoleId = "r-custodian";
    wms.lastRestoreTest = "2020-01-01";
    expect(row(m).light).toBe("red");
    wms.lastRestoreTest = new Date().toISOString().slice(0, 10);
    expect(row(m).light).toBe("green");
    m.systems.find((s) => s.id === "s-files")!.nis2Status = "not-assessed";
    expect(row(m).light).toBe("amber");
  });
  it("Halvard shows red: the plant system's restore test is 14 months old", () => {
    const r = row(createSeed());
    expect(r.light).toBe("red");
    expect(r.what).toContain("Manufacturing execution (MES) (restore test older than 12 months)");
    expect(r.what).toContain("6 systems not assessed.");
  });
  it("Nordvik, the finished example, stays green by its data", () => {
    expect(row(buildNordvik(createBlankModel())).light).toBe("green");
    expect(row(buildNordvikExample(createBlankModel())).light).not.toBe("none");
  });
  it("the restore test date survives the sheet round trip", () => {
    const m = createSeed();
    const csv = exportSystemsCsv(m);
    expect(csv.split("\n")[0]).toContain("Last restore test");
    const blank = createBlankModel();
    const p = previewRegister(blank, "systems", "Name,Last restore test\nPlant MES,2026-03-02\n");
    applyRegister(blank, p);
    expect(blank.systems[0]!.lastRestoreTest).toBe("2026-03-02");
  });
});
