import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fmtDay, fmtDayTime } from "@/lib/dates";

describe("night round B22: one date style", () => {
  it("days read 2026-12-05 and times 2026-12-05 14:07, local time", () => {
    const d = new Date(2026, 11, 5, 14, 7);
    expect(fmtDay(d)).toBe("2026-12-05");
    expect(fmtDayTime(d)).toBe("2026-12-05 14:07");
    expect(fmtDay("not a date")).toBe("—");
  });
  it("stress-test runs and data issues use it instead of the browser locale", () => {
    for (const f of ["src/routes/simulate.tsx", "src/routes/dq-issues.tsx"]) {
      const s = readFileSync(f, "utf8");
      expect(s).not.toMatch(/toLocaleString\(\)|toLocaleDateString\(\)/);
      expect(s).toContain('from "@/lib/dates"');
    }
  });
  it("four owner cost cards sit in one row on wide screens instead of three and an orphan", () => {
    expect(readFileSync("src/routes/missions.tsx", "utf8")).toContain('owners.length === 4 || owners.length >= 7 ? "xl:grid-cols-4" : "lg:grid-cols-3"');
  });
});
