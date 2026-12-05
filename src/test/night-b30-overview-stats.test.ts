import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("night round B30: Start here figures on a phone", () => {
  const s = readFileSync("src/routes/overview.tsx", "utf8");
  it("model health spans the row on a phone; the other two sit side by side; three in a row from sm", () => {
    expect(s).toContain('<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" data-testid="overview-stats">');
    expect(s).toContain('<div className="col-span-2 sm:col-span-1 [&>*]:h-full" data-testid="overview-health"><Stat label={<Term id="health-score">Model health</Term>}');
  });
});
