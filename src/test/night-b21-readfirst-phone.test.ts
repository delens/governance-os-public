import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const rf = readFileSync("src/components/gov/ReadFirst.tsx", "utf8");

describe("night round B21: read-first records are label | value lines on a phone", () => {
  it("facts are a two-column label/value grid below sm, the old grid from sm up", () => {
    expect(rf).toContain('grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs sm:grid-cols-2');
    expect(rf).toContain('data-testid="record-facts"');
  });
  it("each fact wrapper dissolves into the grid on a phone and is a block from sm up", () => {
    expect(rf).toContain('"contents min-w-0 sm:block"');
  });
  it("card padding is tighter on a phone and unchanged on larger screens", () => {
    expect(rf).toContain('"gap-2 p-3 sm:gap-3 sm:p-5 sm:pt-0"');
  });
  it("processing records use the same label | value lines on a phone", () => {
    expect(readFileSync("src/routes/registers.tsx", "utf8")).toContain('<dl className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs sm:grid-cols-2 sm:gap-x-4 sm:gap-y-1 lg:grid-cols-3">');
  });
});
