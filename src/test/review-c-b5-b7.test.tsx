import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { createSeed } from "@/domain/seed";
import { diffModels } from "@/domain/engine/audit";
import { printOnly } from "@/lib/print-only";
import { Field } from "@/components/gov/ReadFirst";

describe("review C B5: the pack prints from page one and compares once", () => {
  it("page one is not kept whole (which could leave it empty) and a file replaces the period comparison", () => {
    const src = readFileSync("src/routes/pack.tsx", "utf8");
    expect(src).not.toMatch(/\.pack-first-page \{ break-inside: avoid/);
    expect(src).toContain("{sp && !diff && (");
  });
});

describe("review C B6", () => {
  it("the change log records policy exception edits", () => {
    const a = createSeed(); const b = structuredClone(a);
    b.policyExceptions![0]!.status = "closed";
    expect(diffModels(a, b).some((e) => e.area === "Policy exceptions")).toBe(true);
  });
  it("the recall call list prints in place, without a pop-up", () => {
    expect(readFileSync("src/components/gov/TraceabilityView.tsx", "utf8")).not.toContain("window.open");
    document.body.innerHTML = '<main><nav id="n"></nav><section id="s"><div id="card"></div><div id="other"></div></section></main>';
    const spy = vi.spyOn(window, "print").mockImplementation(() => {});
    printOnly(document.getElementById("card"));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(document.getElementById("other")!.hasAttribute("data-print-skip")).toBe(true);
    expect(document.getElementById("n")!.hasAttribute("data-print-skip")).toBe(true);
    expect(document.body.classList.contains("print-only")).toBe(true);
    window.dispatchEvent(new Event("afterprint"));
    expect(document.getElementById("other")!.hasAttribute("data-print-skip")).toBe(false);
    expect(document.body.classList.contains("print-only")).toBe(false);
    spy.mockRestore();
  });
  it("an editor field is a labelled group", () => {
    render(<Field label="Retention period"><input aria-label="Months" /></Field>);
    expect(screen.getByRole("group", { name: "Retention period" })).toBeTruthy();
  });
});

describe("review C B7", () => {
  it("the failing-rules cost links to the scorecard, not to Missions", () => {
    const src = readFileSync("src/routes/dq-issues.tsx", "utf8");
    const line = src.split("\n").find((l) => l.includes('data-testid="rules-cost"'))!;
    expect(line).toContain('tab: "scorecard"');
    expect(line).not.toContain('to="/missions"');
  });
});
