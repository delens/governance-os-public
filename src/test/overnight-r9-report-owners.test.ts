import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { buildReport } from "../domain/engine/report";
import { findWeaknesses } from "../domain/engine/validation";
import { findingsForOwner, ownerFromParam } from "../domain/engine/owner-focus";

describe("report: findings by owner", () => {
  const m = createSeed();
  const now = Date.now();
  const r = buildReport(m, now);
  const ws = findWeaknesses(m, now);
  it("every finding is counted once: per owner, or as model-wide", () => {
    expect(r.findingsByOwner.reduce((a, o) => a + o.total, 0) + r.findingsUnattributed).toBe(ws.length);
  });
  it("each row matches what Review shows for that owner", () => {
    for (const o of r.findingsByOwner) {
      const list = findingsForOwner(m, ownerFromParam(o.param), ws);
      expect(o.total, o.owner).toBe(list.length);
      expect(o.critical).toBe(list.filter((w) => w.severity === "critical").length);
      expect(o.high).toBe(list.filter((w) => w.severity === "high").length);
    }
  });
  it("worst first; Halvard: No owner leads with 8 findings", () => {
    const keys = r.findingsByOwner.map((o) => [o.critical, o.high, o.total]);
    for (let i = 1; i < keys.length; i++) {
      const [a, b] = [keys[i - 1]!, keys[i]!];
      expect(a[0]! > b[0]! || (a[0] === b[0] && (a[1]! > b[1]! || (a[1] === b[1] && a[2]! >= b[2]!)))).toBe(true);
    }
    expect(r.findingsByOwner[0]).toMatchObject({ param: "none", owner: "No owner", total: 8 });
  });
  it("the report page renders the table with links to Review", () => {
    const src = readFileSync(join(process.cwd(), "src/routes/report.tsx"), "utf8");
    expect(src).toContain('data-testid="report-findings-by-owner"');
    expect(src).toContain('to="/validate" search={{ owner: o.param }}');
  });
});
