import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "../domain/seed";
import { recallCallList } from "../domain/engine/traceability";
import { recallCsv } from "../domain/engine/audit";
import { buildNordvikExample } from "../domain/examples/nordvik-trace";
import { dqExposure, exposureByOwner } from "../domain/engine/cost";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("recall drill", () => {
  const m = createSeed();
  const rows = recallCallList(m, "cde-batch", "L-2026-1142", "2026-11-01");
  it("lists the systems in chain order, from where the lot comes in", () => {
    expect(rows.map((r) => r.system)).toEqual(["Supplier portal", "ERP (finance & orders)", "Manufacturing execution (MES)", "Warehouse management"]);
    expect(rows.map((r) => r.step)).toEqual([1, 2, 3, 4]);
    expect(rows[0]!.question).toContain("L-2026-1142 since 2026-11-01");
  });
  it("names who runs each system and who answers for the data", () => {
    expect(rows.every((r) => r.custodian !== "")).toBe(true);
    expect(rows[0]!.owner).toBe("Operations Data Owner (Lukas Weber)");
  });
  it("flags the manual hop and where the chain stops", () => {
    expect(rows[1]!.risk).toMatch(/arrives by hand from Supplier portal/);
    expect(rows[3]!.risk).toMatch(/chain stops here/);
    expect(rows[2]!.risk).toBe("");
  });
  it("a clean chain has no weak spots and ends at shipment", () => {
    const n = buildNordvikExample(createBlankModel());
    const lot = n.cdes.find((c) => /lot/i.test(c.name))!;
    const r = recallCallList(n, lot.id, "", "");
    expect(r.length).toBeGreaterThan(2);
    expect(r.every((x) => x.risk === "")).toBe(true);
    expect(r.at(-1)!.question).toMatch(/^Where did the affected lot go/);
  });
  it("exports a CSV with a header row and one row per call", () => {
    const csv = recallCsv(rows).trim().split("\r\n");
    expect(csv[0]).toBe("Step,System,Layer,Who runs it,Who answers for the data,Ask,Watch out");
    expect(csv).toHaveLength(rows.length + 1);
  });
  it("sits on the traceability tab", () => {
    expect(src("src/components/gov/TraceabilityView.tsx")).toContain('data-testid="recall-drill"');
  });
});

describe("cost per owner on Missions", () => {
  it("Missions lists every owner's monthly figure, adding up to the total", () => {
    const m = createSeed();
    const o = exposureByOwner(m);
    expect(o.reduce((a, x) => a + x.cost, 0)).toBe(dqExposure(m).total);
    expect(src("src/routes/missions.tsx")).toContain('data-testid="owner-cost"');
  });
});
