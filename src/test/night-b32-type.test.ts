import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (p.includes("/test") ? [] : walk(p)) : /\.tsx?$/.test(p) ? [p] : []; });

describe("night round B32: no 10 or 11 px text anywhere in the app", () => {
  it("the base badge is 12 px", () => {
    expect(readFileSync("src/components/ui/badge.tsx", "utf8")).toMatch(/px-2\.5 py-0\.5 text-xs font-semibold/);
  });
  it("no source file outside the committee pack (open Lovable PR) uses text-[10px] or text-[11px]", () => {
    const hits = walk("src").filter((f) => !f.endsWith("routes/pack.tsx") && /text-\[1[01]px\]/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
