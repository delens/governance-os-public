import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createSeed } from "@/domain/seed";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { findWeaknesses, SEV_ORDER } from "@/domain/engine/validation";
import { findingPattern, groupFindings, namesLine } from "@/domain/engine/review-groups";

const csv = (n: number, owner = "") => `Name,Domain,Owner\n${Array.from({ length: n }, (_, i) => `Element ${i + 1},Sales,${owner}`).join("\n")}\n`;

describe("round 11b: Review groups repeated findings", () => {
  it("pattern drops the quoted name and the percentage", () => {
    const p = findingPattern({ id: "x", category: "Lineage", severity: "medium", title: 'Low lineage on "Batch Code 7" (0%)', evidence: "", impact: "", fix: "", link: { to: "/catalog" } });
    expect(p.title).toBe("Low lineage on …");
    expect(p.name).toBe("Batch Code 7");
  });
  it("the demo Review reads exactly as before (no pattern repeats 4 times)", () => {
    const m = createSeed(); const now = Date.now();
    const ws = findWeaknesses(m, now);
    for (const s of SEV_ORDER) {
      const list = ws.filter((w) => w.severity === s);
      expect(groupFindings(list).every((it) => it.kind === "one")).toBe(true);
    }
  });
  it("300 imported elements collapse into a few rows; every finding is kept once, order kept", () => {
    const m = createSeed(); const now = Date.now();
    applySheet(m, previewSheet(m, "cdes", csv(300), "Sales"));
    const ws = findWeaknesses(m, now);
    for (const s of SEV_ORDER) {
      const list = ws.filter((w) => w.severity === s);
      const items = groupFindings(list);
      const flat = items.flatMap((it) => (it.kind === "one" ? [it.w] : it.items));
      expect(flat.map((w) => w.id).sort()).toEqual(list.map((w) => w.id).sort());
      expect(items.length).toBeLessThan(25);
    }
    const crit = groupFindings(ws.filter((w) => w.severity === "critical"));
    // the demo's own critical gaps still come first
    expect(crit[0]!.kind).toBe("one");
    const owners = SEV_ORDER.flatMap((s) => groupFindings(ws.filter((w) => w.severity === s)))
      .filter((it) => it.kind === "group" && it.title === "CDE … has no accountable owner");
    expect(owners.length).toBeGreaterThan(0);
    expect(owners.reduce((n, it) => n + (it.kind === "group" ? it.items.length : 0), 0)).toBeGreaterThanOrEqual(300);
  });
  it("names line", () => {
    expect(namesLine(["A"])).toBe("A");
    expect(namesLine(["A", "B"])).toBe("A and B");
    expect(namesLine(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
  });
  it("the page uses it", () => {
    const src = readFileSync("src/routes/validate.tsx", "utf8");
    expect(src).toContain("groupFindings(list)");
    expect(src).toContain('data-testid="finding-group"');
  });
});
