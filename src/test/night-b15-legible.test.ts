import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(p, "utf8");

describe("night round B15: running text is at least 12 px on a phone", () => {
  it("data contracts cards use 12 px for their details", () => {
    const s = src("src/routes/registers.tsx");
    const contracts = s.slice(s.indexOf("function ContractsTab"), s.indexOf("function DocumentsTab"));
    expect(contracts).not.toMatch(/text-\[1[01]px\]/);
  });
  it("the export preview and mapping note are 12 px", () => {
    const s = src("src/routes/export.tsx");
    expect(s).not.toContain("font-mono text-[10px]");
    expect(s).not.toContain('mt-2 text-[11px] text-muted-foreground">Indicative mapping');
  });
  it("RACI phone cards (held by, warnings, issues) are 12 px", () => {
    const s = src("src/routes/design.tsx");
    expect(s).not.toMatch(/px-2 py-0\.5 text-\[11px\] text-muted-foreground/);
    expect(s).not.toMatch(/mt-1 text-\[11px\] text-destructive/);
  });
});

describe("night round B15: lineage systems off the path stay readable", () => {
  it("off-path systems are dashed and muted, not faded with opacity (contrast)", () => {
    const s = readFileSync("src/routes/catalog.tsx", "utf8");
    expect(s).toContain('"border-dashed text-muted-foreground"');
    expect(s).not.toMatch(/path\.has\(s\.id\) \? "border-primary bg-primary\/10" : "opacity-50"/);
  });
});
