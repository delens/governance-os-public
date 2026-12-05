import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createBlankModel } from "../domain/engine/from-answers";
import { createSeed } from "../domain/seed";
import { applyStarterPack, needsStarterPack, starterPackFor, weakestMission } from "../domain/engine/starter-pack";
import { StackTable } from "../components/gov/StackTable";
import { labelCells } from "../lib/label-cells";
import { MISSIONS } from "../domain/missions";

const src = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
afterEach(cleanup);

describe("starter items for the weakest area", () => {
  it("every area has a starter pack with processes and critical data", () => {
    for (const x of MISSIONS) {
      const p = starterPackFor(x.id)!;
      expect(p.processes.length).toBeGreaterThan(0);
      expect(p.cdes.length).toBeGreaterThan(0);
    }
  });
  it("is offered to an own model with answers and no critical data, once", () => {
    const blank = createBlankModel();
    expect(needsStarterPack(blank)).toBe(false);
    expect(needsStarterPack(createSeed())).toBe(false);
    const m = createBlankModel();
    const qid = Object.keys(createSeed().answers)[0]!;
    m.answers = { [qid]: 1 };
    const w = weakestMission(m);
    expect(w).toBeTruthy();
    expect(needsStarterPack(m)).toBe(true);
    const added = applyStarterPack(m, w!.id);
    expect(added.cdes).toBeGreaterThan(0);
    expect(m.cdes.every((c) => c.ownerRoleId === null)).toBe(true);
    expect(needsStarterPack(m)).toBe(false);
    const again = applyStarterPack(m, w!.id);
    expect(again).toEqual({ processes: 0, cdes: 0 });
  });
});

describe("phone card tables", () => {
  it("copies headings onto cells and puts the row menu in the corner", () => {
    const { container } = render(
      <StackTable>
        <thead><tr><th>Name</th><th>Owner</th><th /></tr></thead>
        <tbody><tr><td>A</td><td>B</td><td><button type="button">⋯</button></td></tr><tr><td colSpan={3}>wide</td></tr></tbody>
      </StackTable>,
    );
    const t = container.querySelector("table")!;
    labelCells(t);
    const tds = t.querySelectorAll("tbody tr:first-child td");
    expect(t.className).toContain("stack-table");
    expect(tds[0]!.getAttribute("data-label")).toBe("Name");
    expect(tds[1]!.getAttribute("data-label")).toBe("Owner");
    expect(tds[2]!.getAttribute("data-sc")).toBe("action");
    expect(t.querySelector("td[colspan]")!.hasAttribute("data-label")).toBe(false);
  });
  it("the remaining wide tables use it", () => {
    // DqRules and configure lead with read-first cards (night round B5). Review-b R9 adds an opt-in table that phones never get.
    expect(src("components/gov/DqRules.tsx")).toMatch(/layout === "table" && !phone/);
    expect(src("routes/configure.tsx")).toMatch(/view === "table" && !phone/);
    for (const f of ["routes/dq-issues.tsx", "routes/simulate.tsx", "routes/protect.tsx", "routes/change.tsx", "components/gov/DqScorecard.tsx"]) {
      expect(src(f)).toContain("<StackTable");
      expect(src(f)).not.toMatch(/<Table[ >]/);
    }
    expect(src("components/gov/DqRules.tsx")).not.toContain('"min-w-[980px]"');
  });
});

describe("one copy of the shared pieces", () => {
  it("protect and change use the shared section header, empty state and status badge", () => {
    for (const f of ["routes/protect.tsx", "routes/change.tsx"]) {
      const s = src(f);
      expect(s).not.toMatch(/function (SectionHeader|EmptyState)\(/);
      expect(s).not.toContain("STATUS_TONE");
      expect(s).toContain('from "@/components/gov/section"');
    }
  });
  it("the header no longer repeats the demo tag or the banner's sign-in link", () => {
    const s = src("components/gov/AppShell.tsx");
    expect(s).not.toContain('{own ? "Local" : "Demo"}');
    expect(s).not.toContain("to keep work safe, or");
  });
});
