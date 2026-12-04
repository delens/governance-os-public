import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { dqExposure, exposureByOwner } from "../domain/engine/cost";
import { ownerFocus } from "../domain/engine/owner-focus";

describe("owner drill-down from the Missions cost list", () => {
  const m = createSeed();
  const owners = exposureByOwner(m);
  it("each owner's cost items add up to the figure on their card", () => {
    for (const o of owners) {
      const f = ownerFocus(m, o.ownerRoleId);
      expect(f.cost, o.owner).toBe(o.cost);
      expect(f.costItems.length, o.owner).toBe(o.count);
    }
    expect(owners.reduce((a, o) => a + ownerFocus(m, o.ownerRoleId).cost, 0)).toBe(dqExposure(m).total);
  });
  it("a named owner sees their issues, data and the findings that point at them", () => {
    const sales = ownerFocus(m, owners.find((o) => o.owner === "Sales Data Owner")!.ownerRoleId);
    expect(sales.holder).toBe("Marco Bellini");
    expect(sales.issues.map((i) => i.id)).toContain("DQ-1041");
    expect(sales.cdes.map((c) => c.name)).toContain("Net Revenue");
    expect(sales.findings.some((w) => w.title.includes("DQ-1041") && w.severity === "critical")).toBe(true);
  });
  it("'No owner' lists the unowned critical data and the missing-owner findings, worst first", () => {
    const none = ownerFocus(m, null);
    expect(none.owner).toBe("No owner");
    expect(none.cdes.map((c) => c.name).sort()).toEqual(["Customer Segment", "Inventory on Hand", "Supplier Lead Time"]);
    expect(none.issues.map((i) => i.id).sort()).toEqual(["DQ-1042", "DQ-1046", "DQ-1050"]);
    expect(none.findings[0]!.severity).toBe("critical");
    expect(none.findings.filter((w) => /has no accountable owner/.test(w.title))).toHaveLength(3);
    expect(none.reviews).toEqual([]);
  });
  it("the cards open the panel", () => {
    const s = readFileSync(join(process.cwd(), "src/routes/missions.tsx"), "utf8");
    expect(s).toContain('data-testid="owner-focus"');
    expect(s).toContain("aria-expanded={on}");
  });
});
