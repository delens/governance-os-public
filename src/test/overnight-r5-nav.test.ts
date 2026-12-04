import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_GUIDE } from "../domain/guide";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("registers navigation", () => {
  const s = src("src/routes/registers.tsx");
  it("groups the nine registers under four plain headings", () => {
    for (const g of ['"Shared data"', '"Privacy and records"', '"Delivery"', '"History"']) expect(s).toContain(`label: ${g}`);
    expect(s.match(/\{ id: "[a-z]+", name: "/g)).toHaveLength(9);
  });
  it("uses one picker on a phone instead of four rows of tabs", () => {
    expect(s).toContain('aria-label="Choose a register"');
    expect(s).toContain('className="hidden h-auto flex-wrap');
  });
  it("the intro names every group", () => {
    const p = PAGE_GUIDE["/registers"]!.purpose;
    for (const w of ["shared data", "privacy and records", "delivery", "traceability", "change log"]) expect(p.toLowerCase()).toContain(w);
  });
});
