import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildReport, previewByPeriod, NEXT90_PER_PERIOD } from "@/domain/engine/report";
import { createSeed } from "@/domain/seed";

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("round 2 review fixes", () => {
  it("keeps the first two actions per period, in order", () => {
    const items = ["a", "a", "a", "b", "c", "c", "c", "c"].map((when, i) => ({
      when,
      title: `t${i}`,
    }));
    expect(previewByPeriod(items, 2).map((x) => x.title)).toEqual(["t0", "t1", "t3", "t4", "t5"]);
    expect(previewByPeriod([], 2)).toEqual([]);
  });

  it("gives the demo report a short 90-day list that still covers every period", () => {
    const r = buildReport(createSeed(), Date.parse("2026-12-03T12:00:00Z"));
    expect(r.next90.length).toBeGreaterThan(r.next90Preview.length);
    const periods = new Set(r.next90.map((x) => x.when));
    expect(new Set(r.next90Preview.map((x) => x.when))).toEqual(periods);
    for (const p of periods)
      expect(r.next90Preview.filter((x) => x.when === p).length).toBeLessThanOrEqual(
        NEXT90_PER_PERIOD,
      );
    const report = src("routes/report.tsx");
    expect(report).not.toMatch(/<h1/);
    expect(report).toContain("Show all ${r.next90.length}");
  });

  it("folds the lower half of Start here behind one button", () => {
    const t = src("routes/overview.tsx");
    expect(t).toContain("const [showAll, setShowAll] = useState(false);");
    expect(t).toContain('aria-controls="full-dashboard"');
    expect(t).toMatch(/\{showAll && \(\s*<div id="full-dashboard"/);
  });

  it("shows five weaknesses per severity on Review, with Show all", () => {
    const t = src("routes/validate.tsx");
    expect(t).toContain("const REVIEW_GROUP_PREVIEW = 5;");
    expect(t).toContain("aria-pressed={active}");
    expect(t).not.toContain('className="cursor-pointer" onClick');
  });

  it("opens only the first Blueprint section on screen but prints every section", () => {
    const t = src("routes/implement.tsx");
    expect(t).toContain("bp.sections.slice(0, 1)");
    expect(t).toContain('"hidden print:mt-2 print:block"');
    expect(t).toContain("Open all sections");
  });

  it("caps roadmap phases at six on screen and prints them all", () => {
    const t = src("routes/roadmap.tsx");
    expect(t).toContain("const PHASE_PREVIEW = 6;");
    expect(t).toContain('"hidden print:block"');
  });

  it("puts the one primary action next to the logo on phones", () => {
    const t = src("components/gov/PublicShell.tsx");
    expect(t).toContain('className="h-10 px-3 sm:hidden"');
    expect(t).toContain(
      'className="hidden sm:inline-flex sm:h-8 sm:px-3"><Link to="/overview">Try the demo',
    );
  });

  it("makes the way back from /try look like a link", () => {
    expect(src("routes/try.tsx")).toMatch(
      /text-primary underline underline-offset-4[^>]*><span aria-hidden="true">←<\/span>Back to the Halvard Group demo/,
    );
  });

  it("keeps per-row weakness buttons secondary so the page has one primary action", () => {
    const t = src("components/gov/ui.tsx");
    expect(t).toContain('variant="ghost" className="h-9 text-xs sm:h-7"');
    expect(t).toContain('<Button size="sm" variant="outline" className="h-9 text-xs sm:h-7" onClick');
  });
});
