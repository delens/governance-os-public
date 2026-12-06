import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { registerSummary } from "../domain/engine/register-gaps";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("report prints cleanly", () => {
  it("sections flow on instead of jumping whole to the next page", () => {
    expect(read("src/routes/report.tsx")).not.toContain("break-inside-avoid-page");
  });
  it("print CSS: page numbers, repeated table headers, white paper, headings kept with content", () => {
    const css = read("src/styles.css");
    expect(css).toContain('@bottom-right { content: "Page " counter(page) " of " counter(pages);');
    expect(css).toContain("thead { display: table-header-group; }");
    expect(css).toContain("main, .report { background: white !important; }");
    expect(css).toContain(".report-section > p, .report-section h3 { break-after: avoid; }");
  });
  it("dates and results do not wrap mid-value", () => {
    const src = read("src/routes/report.tsx");
    expect(src).toContain('className="whitespace-nowrap font-mono text-xs">{i.due}</span>');
    expect(src).toContain('className="whitespace-nowrap font-mono text-xs">{x.acceptable}% / {x.minimum}%</span>');
  });
});

describe("plain plurals in the registers line", () => {
  it("one certified report on red data reads as a sentence", () => {
    const row = registerSummary(createSeed()).find((r) => r.register === "Certified reports")!;
    expect(row.headline).toBe("5 of 9 reports with a valid certificate; 1 certified report uses red data");
    expect(row.headline).not.toContain("(s)");
  });
});
