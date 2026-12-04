import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { buildReport, unattributedLine } from "../domain/engine/report";
import { findWeaknesses } from "../domain/engine/validation";
import { ownerOfFinding } from "../domain/engine/owner-focus";

describe("report: what 'the model as a whole' means", () => {
  const m = createSeed();
  const now = Date.now();
  const r = buildReport(m, now);
  it("top categories are counted from the model-wide findings, largest first, at most three", () => {
    const mw = findWeaknesses(m, now).filter((w) => ownerOfFinding(m, w) === undefined);
    expect(r.findingsUnattributed).toBe(mw.length);
    expect(r.findingsUnattributedTop.length).toBeLessThanOrEqual(3);
    for (const t of r.findingsUnattributedTop) expect(t.n).toBe(mw.filter((w) => w.category === t.category).length);
    const ns = r.findingsUnattributedTop.map((t) => t.n);
    expect([...ns].sort((a, b) => b - a)).toEqual(ns);
  });
  it("Halvard reads as one honest line", () => {
    // Counts move as the seed grows, so check the shape and that the numbers are the computed ones.
    const line = unattributedLine(r.findingsUnattributed, r.findingsUnattributedTop);
    expect(line).toMatch(/^\d+ more findings concern the model as a whole rather than one owner\. Largest groups: AI data rules \(\d+\), RACI \(\d+\) and Certified reports \(\d+\)\.$/);
    expect(line.startsWith(`${r.findingsUnattributed} more findings`)).toBe(true);
    for (const t of r.findingsUnattributedTop) expect(line).toContain(`${t.category} (${t.n})`);
  });
  it("wording: singular, 'mostly' only when the groups are more than half, empty when none", () => {
    expect(unattributedLine(0, [])).toBe("");
    expect(unattributedLine(1, [{ category: "RACI", n: 1 }])).toBe("1 more finding concerns the model as a whole rather than one owner, mostly RACI (1).");
    expect(unattributedLine(5, [{ category: "Lineage", n: 3 }, { category: "RACI", n: 1 }])).toBe("5 more findings concern the model as a whole rather than one owner, mostly Lineage (3) and RACI (1).");
  });
  it("the page uses it", () => {
    expect(readFileSync(join(process.cwd(), "src/routes/report.tsx"), "utf8")).toContain('data-testid="report-model-wide">{unattributedLine(r.findingsUnattributed, r.findingsUnattributedTop)}');
  });
});
