import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { DRILL_AREA, recallDrillEntry, recallDrillLine, recallDrills } from "../domain/engine/traceability";
import { appendAudit, changeLogCsv } from "../domain/engine/audit";
import { buildReport } from "../domain/engine/report";
import { blueprintMarkdown, buildBlueprint } from "../domain/engine/blueprint";
import { useGov } from "../store/model";

describe("record this drill", () => {
  it("the entry names the element, the lot, the systems and the weak spots", () => {
    const m = createSeed();
    const e = recallDrillEntry(m, "cde-batch", "L-2026-1142", "2026-11-01", "2026-12-04T03:30:00.000Z");
    expect(e.area).toBe(DRILL_AREA);
    expect(e.kind).toBe("change");
    expect(e.action).toBe("added");
    expect(e.label).toBe("Batch / Lot Number · lot L-2026-1142");
    expect(e.detail).toBe("since 2026-11-01 · 4 systems to query · 2 weak spots: ERP (finance & orders), Warehouse management");
  });
  it("the report and blueprint say when none is on record, then show the last one", () => {
    const m = createSeed();
    const row = () => buildReport(m).registers.find((r) => r.register === "Traceability")!;
    expect(row().headline).toContain("no recall drill recorded yet");
    appendAudit(m, [recallDrillEntry(m, "cde-batch", "L-1", "", "2026-11-20T10:00:00.000Z")]);
    appendAudit(m, [recallDrillEntry(m, "cde-batch", "L-2", "", "2026-12-04T03:30:00.000Z")]);
    expect(recallDrills(m).map((d) => d.label)).toEqual(["Batch / Lot Number · lot L-2", "Batch / Lot Number · lot L-1"]);
    expect(recallDrillLine(m)).toBe("last recall drill 4 Dec 2026: Batch / Lot Number · lot L-2, 2 weak spots");
    expect(row().headline).toContain("last recall drill 4 Dec 2026");
    expect(blueprintMarkdown(buildBlueprint(m))).toContain("last recall drill 4 Dec 2026");
    expect(changeLogCsv(recallDrills(m))).toContain("Recall drills");
  });
});

describe("store", () => {
  beforeEach(() => useGov.setState({ model: createSeed() }));
  it("recordRecallDrill appends one change-log entry and bumps the version", () => {
    const before = useGov.getState().model;
    useGov.getState().recordRecallDrill("cde-batch", "L-9", "2026-11-15");
    const after = useGov.getState().model;
    expect(after.version).toBe(before.version + 1);
    expect((after.auditLog ?? []).length).toBe((before.auditLog ?? []).length + 1);
    expect(recallDrills(after)[0]!.label).toBe("Batch / Lot Number · lot L-9");
  });
  it("the drill card offers the record button and shows the last drill", () => {
    const v = readFileSync(join(process.cwd(), "src/components/gov/TraceabilityView.tsx"), "utf8");
    expect(v).toContain("Record this drill");
    expect(v).toContain('data-testid="last-drill"');
  });
});
