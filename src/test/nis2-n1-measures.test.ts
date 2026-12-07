import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { regulatoryRisk } from "@/domain/engine/pack";
import { measureGaps, nis2Overview, nis2SystemGaps } from "@/domain/engine/nis2";
import { exportSystemsCsv } from "@/domain/engine/sheet-export";
import { applyRegister, previewRegister } from "@/domain/engine/register-import";
import type { DataSystem } from "@/domain/types";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const sys = (over: Partial<DataSystem>): DataSystem => ({ id: "s", name: "S", layer: "Source", tech: "", custodianRoleId: "r1", recoveryTested: true, classification: "Internal", nis2Status: "may-be-in-scope", ...over });
const ALL_YES = { nis2Access: "yes", nis2Vulnerabilities: "yes", nis2Encryption: "yes", nis2IncidentHandling: "yes", nis2SupplierSecurity: "yes" } as const;
const row = (m: ReturnType<typeof createSeed>) => regulatoryRisk(m, Date.now()).find((r) => r.area === "Resilience (NIS2)")!;

describe("NIS2 N1: Article 21 measures per system", () => {
  it("only systems possibly in scope are asked, and not known counts as not done", () => {
    expect(measureGaps(sys({ nis2Status: "out-of-scope" }))).toEqual([]);
    expect(measureGaps(sys({ nis2Status: "not-assessed" }))).toEqual([]);
    expect(measureGaps(sys({})).map((x) => x.label)).toEqual(["Access control and MFA", "Vulnerability handling", "Encryption", "Incident handling", "Supplier security"]);
    expect(measureGaps(sys({ ...ALL_YES }))).toEqual([]);
    expect(measureGaps(sys({ ...ALL_YES, nis2Encryption: "no" })).map((x) => [x.label, x.answer])).toEqual([["Encryption", "no"]]);
  });
  it("a system's gaps list the red concerns first, then the measures", () => {
    expect(nis2SystemGaps(sys({ ...ALL_YES }), NOW)).toEqual([]);
    expect(nis2SystemGaps(sys({ ...ALL_YES, custodianRoleId: null, nis2Access: "no" }), NOW)).toEqual(["no owner", "Access control and MFA is missing"]);
    expect(nis2SystemGaps(sys({ nis2Status: "out-of-scope", custodianRoleId: null }), NOW)).toEqual([]);
  });
  it("an unknown or no on a critical measure is amber; a missing owner or restore is red; supplier security alone does not move the light", () => {
    const m = createBlankModel();
    m.systems = [sys({ ...ALL_YES })];
    expect(nis2Overview(m, NOW).light).toBe("green");
    m.systems = [sys({ ...ALL_YES, nis2SupplierSecurity: "unknown" })];
    expect(nis2Overview(m, NOW).light).toBe("green");
    m.systems = [sys({ ...ALL_YES, nis2Vulnerabilities: "unknown" })];
    const o = nis2Overview(m, NOW);
    expect([o.light, o.what]).toEqual(["amber", "Article 21 measures missing or not known: S (vulnerability handling (not known))."]);
    m.systems = [sys({ ...ALL_YES, nis2Vulnerabilities: "unknown", recoveryTested: false })];
    expect(nis2Overview(m, NOW).light).toBe("red");
    m.systems = [sys({ ...ALL_YES, custodianRoleId: null })];
    expect(nis2Overview(m, NOW).light).toBe("red");
  });
  it("a system left with no answers is amber, so a new in-scope system never reads green by default", () => {
    const m = createBlankModel();
    m.systems = [sys({})];
    expect(nis2Overview(m, NOW).light).toBe("amber");
  });
  it("an empty model shows nothing assessed and no counts", () => {
    const o = nis2Overview(createBlankModel(), NOW);
    expect([o.light, o.inScope, o.systemsWithGaps, o.red.length, o.amber.length]).toEqual(["none", 0, 0, 0, 0]);
  });
  it("Halvard stays red (the plant system) with a believable mix, and its health score is unchanged at 39", () => {
    const m = createSeed();
    expect(row(m).light).toBe("red");
    expect(row(m).what).toContain("Manufacturing execution (MES) (restore test older than 12 months)");
    expect(row(m).what).toContain("Article 21 measures missing or not known: Warehouse management (vulnerability handling (no), incident handling (not known)), Manufacturing execution (MES) (access control and MFA (no), vulnerability handling (not known), encryption (no))");
    expect(healthScore(findWeaknesses(m))).toBe(39);
  });
  it("Nordvik stays green by its data: every system in scope has all five answers", () => {
    const m = buildNordvik(createBlankModel());
    expect(m.systems.filter((s) => s.nis2Status === "may-be-in-scope").every((s) => measureGaps(s).length === 0)).toBe(true);
    expect(row(m).light).toBe("green");
  });
  it("the answers survive the sheet round trip", () => {
    const m = createSeed();
    const csv = exportSystemsCsv(m);
    expect(csv.split("\n")[0]).toContain("Access control and MFA");
    expect(csv).toContain("Not known");
    const blank = createBlankModel();
    const p = previewRegister(blank, "systems", "Name,NIS2,Access control and MFA,Encryption,Incident handling\nPlant MES,May be in scope,No,Yes,Not known\n");
    applyRegister(blank, p);
    const s = blank.systems[0]!;
    expect([s.nis2Access, s.nis2Encryption, s.nis2IncidentHandling, s.nis2Vulnerabilities]).toEqual(["no", "yes", "unknown", undefined]);
  });
});
