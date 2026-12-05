import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DIAGNOSTIC } from "@/domain/diagnostic";
import { modelFromDiagnostic } from "@/domain/engine/from-answers";
import { assessedMissionIds, overallMaturity } from "@/domain/engine/maturity";
import { buildReport } from "@/domain/engine/report";
import { PAGE_GUIDE } from "@/domain/guide";
import { createSeed } from "@/domain/seed";

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");
const quick = DIAGNOSTIC.filter((q) => q.inQuick).map((q) => q.id);

describe("round 4: first useful output", () => {
  it("three quick answers at Emerging give 2 / 5, not 1 / 5", () => {
    const m = modelFromDiagnostic({ answers: Object.fromEntries(quick.map((id) => [id, 2])) });
    expect(assessedMissionIds(m)).toHaveLength(3);
    expect(overallMaturity(m)).toBe(2);
  });
  it("the full demo still averages all six missions", () => {
    const m = createSeed();
    expect(assessedMissionIds(m)).toHaveLength(6);
    expect(overallMaturity(m)).toBe(2.2);
  });
  it("the report and Start here say how many missions the maturity is based on", () => {
    const m = modelFromDiagnostic({ answers: Object.fromEntries(quick.map((id) => [id, 3])) });
    expect(buildReport(m).summary.missionsAssessed).toBe(3);
    expect(src("domain/engine/maturity.ts")).toContain("of 6 missions assessed");
    expect(src("routes/report.tsx")).toContain("maturityFigure(");
    expect(src("routes/overview.tsx")).toContain("maturityFigure(");
    expect(src("components/gov/DiagnosticReport.tsx")).toContain('data-testid="assessed-note"');
  });
  it("the quick diagnostic offers a Next situation button", () => {
    expect(src("routes/try.tsx")).toContain('data-testid="try-next"');
    expect(src("routes/try.tsx")).toContain("Next situation:");
  });
});

describe("round 4: first impression and meta", () => {
  it("Start here leads with what the product does", () => {
    expect(PAGE_GUIDE["/overview"]!.purpose.startsWith("Governance OS helps a data leader")).toBe(true);
  });
  it("the home page title and description state the value, with og:url and site name", () => {
    const s = src("routes/index.tsx");
    expect(s).toContain("Your data governance operating model, designed and tested");
    expect(s).toContain("og:site_name");
    expect(s).toContain("og:url");
    expect(s).not.toContain('"Open the Halvard Group demo — a pre-filled');
  });
  it("the root no longer promises a large image card without an image, and sets a theme colour", () => {
    const r = src("routes/__root.tsx");
    expect(r).not.toContain("summary_large_image");
    expect(r).toContain("theme-color");
  });
  it("web fonts are self-hosted: no third-party font stylesheet blocks the first paint", () => {
    const r = src("routes/__root.tsx");
    expect(r).not.toContain("fonts.googleapis.com");
    expect(src("styles.css")).toContain('@import "@fontsource/ibm-plex-sans/latin-400.css"');
    expect(r).not.toContain("useDeferredFont");
  });
  it("try page title matches its heading", () => {
    expect(src("routes/try.tsx")).toContain('{ title: "Assess your own company · Governance OS" }');
  });
});

describe("round 4: accessibility", () => {
  it("success and destructive text colours meet 4.5:1 on their tinted badges", () => {
    const css = src("styles.css");
    expect(css).toContain("--destructive: oklch(0.5 0.2 27);");
    expect(css).toContain("--success: oklch(0.48 0.12 155);");
  });
  it("glossary terms inside uppercase labels keep the label's case", () => {
    expect(src("components/gov/help.tsx")).toContain("[text-transform:inherit]");
  });
  it("public pages have a skip link to the main content", () => {
    const s = src("components/gov/PublicShell.tsx");
    expect(s).toContain('href="#public-main"');
    expect(s).toContain('id="public-main"');
  });
  it("Quality page selects have accessible names", () => {
    const s = src("routes/dq-issues.tsx");
    for (const l of ["Filter by severity", "Root cause", "Critical data element", "Severity", "Affected report"]) expect(s).toContain(`aria-label="${l}"`);
  });
});

describe("round 4: leftover wording", () => {
  it("uses Stress-test instead of simulation in visible text", () => {
    expect(src("routes/overview.tsx")).not.toContain('"Last simulation"');
    expect(src("routes/overview.tsx")).not.toContain("Recent simulation runs");
    expect(src("domain/engine/blueprint.ts")).not.toContain("No simulation has been run");
    expect(src("domain/engine/simulation.ts")).not.toContain("evidence: `Simulation ");
  });
});
