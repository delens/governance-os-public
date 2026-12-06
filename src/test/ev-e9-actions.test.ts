import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = (p: string) => readFileSync(`src/${p}`, "utf8");

describe("evening E9: Start here and the diagnostic's plan name the action, like the pack", () => {
  it("the biggest-gap card leads with the action and gives the situation as the reason", () => {
    expect(src("routes/overview.tsx")).toContain("label: top.action, why: `Why: “${top.title}”. ${top.situation}`");
    expect(src("routes/overview.tsx")).not.toContain("Start with: ${top.title}");
  });
  it("the diagnostic's 90-day plan rows show the action first", () => {
    expect(src("components/gov/DiagnosticReport.tsx")).toContain('<span className="font-medium">{planAction(item)}</span>');
  });
});
