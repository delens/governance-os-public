import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("unknown paths", () => {
  it("are caught by a child route so the static shell hydrates without a mismatch", () => {
    expect(src("src/routes/$.tsx")).toContain('createFileRoute("/$")');
    expect(src("src/routeTree.gen.ts")).toContain("'/$'");
  });
  it("the 404 page is not indexed and points back to the start", () => {
    const s = src("src/routes/$.tsx");
    expect(s).toContain('content: "noindex"');
    expect(s).toContain('to="/"');
  });
  it("the cost card does not widen the page on a phone", () => {
    expect(src("src/components/gov/DqScorecard.tsx")).toContain("grid grid-cols-[minmax(0,1fr)] gap-4");
  });
});
