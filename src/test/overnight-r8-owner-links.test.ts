import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { findWeaknesses } from "../domain/engine/validation";
import { exposureByOwner } from "../domain/engine/cost";
import { findingsForOwner, ownerFocus, ownerFromParam, ownerOfFinding, ownerParam } from "../domain/engine/owner-focus";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("owner ↔ findings links", () => {
  const m = createSeed();
  const ws = findWeaknesses(m);
  it("the owner panel and the filtered Review list show the same findings", () => {
    for (const o of exposureByOwner(m)) {
      const panel = ownerFocus(m, o.ownerRoleId).findings.map((f) => f.title);
      expect(findingsForOwner(m, o.ownerRoleId, ws).map((w) => w.title), o.owner).toEqual(panel);
    }
  });
  it("a finding links back to the owner whose panel lists it", () => {
    for (const w of ws) {
      const o = ownerOfFinding(m, w);
      if (o === undefined) continue;
      expect(ownerFocus(m, o).findings.map((f) => f.title), w.title).toContain(w.title);
    }
  });
  it("maps the demo's key findings sensibly", () => {
    const of = (re: RegExp) => ownerOfFinding(m, ws.find((w) => re.test(w.title))!);
    expect(of(/DQ-1041 breached SLA/)).toBe(m.dqIssues.find((i) => i.id === "DQ-1041")!.ownerRoleId ?? m.cdes.find((c) => c.id === m.dqIssues.find((i) => i.id === "DQ-1041")!.cdeId)!.ownerRoleId);
    expect(of(/"Inventory on Hand" has no accountable owner/)).toBeNull();
    expect(of(/below minimum on Unit Price/)).toBe(m.cdes.find((c) => c.name === "Unit Price")!.ownerRoleId);
    expect(of(/Multiple Accountable roles/)).toBeUndefined();
  });
  it("round-trips the URL value, with 'none' for nobody", () => {
    expect(ownerParam(null)).toBe("none");
    expect(ownerFromParam("none")).toBeNull();
    expect(ownerFromParam(ownerParam("r-sales-owner"))).toBe("r-sales-owner");
  });
  it("is wired on both pages", () => {
    const v = src("src/routes/validate.tsx");
    expect(v).toContain("validateSearch");
    expect(v).toContain('data-testid="owner-filter"');
    expect(src("src/components/gov/ui.tsx")).toContain('data-testid="finding-owner"');
    const mi = src("src/routes/missions.tsx");
    expect(mi).toContain('data-testid="owner-review-link"');
    expect(mi).toContain("ownerFromParam(ownerP)");
  });
});
