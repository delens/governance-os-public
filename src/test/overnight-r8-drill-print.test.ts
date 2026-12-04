import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { recallCallList, recallDrillEntry, recallPrintHtml } from "../domain/engine/traceability";
import { appendAudit } from "../domain/engine/audit";
import { buildReport } from "../domain/engine/report";

describe("recall drill print view", () => {
  const m = createSeed();
  const rows = recallCallList(m, "cde-batch", "L-2026-1142", "2026-11-01");
  const html = recallPrintHtml({ company: "Halvard Group", cdeName: "Batch / Lot Number", lot: "L-2026-1142", since: "2026-11-01", rows, printedAt: "2026-12-04" });
  it("is one landscape page with every system in order and the weak spots marked", () => {
    expect(html).toContain("@page{size:A4 landscape");
    expect(html).toContain("Recall call list: Batch / Lot Number");
    expect(html).toContain("lot L-2026-1142, since 2026-11-01 · 4 systems to query, 2 with a known weak spot · printed 2026-12-04");
    const order = rows.map((r) => html.indexOf(`<b>${r.system.replace(/&/g, "&amp;")}</b>`));
    expect(order.every((x) => x > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html.match(/class="weak"/g)).toHaveLength(2);
    expect(html).toContain("Called / answer");
  });
  it("escapes what people type", () => {
    const h = recallPrintHtml({ company: "A&B", cdeName: "<x>", lot: "\"><script>", since: "", rows: [] });
    expect(h).not.toContain("<script>");
    expect(h).toContain("A&amp;B");
    expect(h).toContain("&lt;x&gt;");
  });
  it("the card has the print button", () => {
    expect(readFileSync(join(process.cwd(), "src/components/gov/TraceabilityView.tsx"), "utf8")).toContain('data-testid="print-call-list"');
  });
});

describe("last three drills in the report", () => {
  it("is empty until a drill is recorded, then lists the three newest", () => {
    const m = createSeed();
    expect(buildReport(m).recallDrills).toEqual([]);
    for (const [i, lot] of ["L-1", "L-2", "L-3", "L-4"].entries()) appendAudit(m, [recallDrillEntry(m, "cde-batch", lot, "", `2026-12-0${i + 1}T09:00:00.000Z`)]);
    const d = buildReport(m).recallDrills;
    expect(d.map((x) => x.label)).toEqual(["Batch / Lot Number · lot L-4", "Batch / Lot Number · lot L-3", "Batch / Lot Number · lot L-2"]);
    expect(d[0]).toMatchObject({ date: "2026-12-04", detail: "4 systems to query · 2 weak spots: ERP (finance & orders), Warehouse management" });
    expect(readFileSync(join(process.cwd(), "src/routes/report.tsx"), "utf8")).toContain('data-testid="report-drills"');
  });
});
