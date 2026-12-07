import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { exceptionFigures } from "@/domain/engine/registers";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { ExceptionsPair } from "@/components/gov/ExceptionsPair";

describe("review D: policy exceptions beside the health score", () => {
  it("Halvard has one exception in force and one that ran out", () => {
    expect(exceptionFigures(createSeed())).toEqual({ active: 1, expired: 1 });
  });
  it("Nordvik has none that ran out", () => {
    expect(exceptionFigures(buildNordvik(createBlankModel())).expired).toBe(0);
  });
  it("an approved exception past its end counts as expired; one still running counts as active; requested and closed count as neither", () => {
    const m = createSeed();
    const base = m.policyExceptions![0]!;
    const mk = (status: typeof base.status, expiresOn: string) => ({ ...base, id: `x-${status}-${expiresOn}`, status, expiresOn });
    m.policyExceptions = [mk("approved", "2020-01-01"), mk("approved", "2099-01-01"), mk("requested", "2099-01-01"), mk("closed", "2020-01-01")];
    expect(exceptionFigures(m)).toEqual({ active: 1, expired: 1 });
  });
  it("the figure does not move the health score", () => {
    const a = createSeed();
    const b = createSeed();
    b.policyExceptions = [];
    expect(healthScore(findWeaknesses(a))).toBe(healthScore(findWeaknesses(b)));
  });
  it("renders 'N active, M expired' with the expired count in red", () => {
    render(<ExceptionsPair m={createSeed()} />);
    expect(screen.getByTestId("exceptions-pair").textContent).toBe("Policy exceptions: 1 active, 1 expired");
    expect(screen.getByText("1 expired").className).toContain("text-destructive");
    cleanup();
  });
  it("is shown where health is the headline: overview, pack page 1 and report", () => {
    for (const f of ["src/routes/overview.tsx", "src/routes/pack.tsx", "src/routes/report.tsx"]) expect(readFileSync(f, "utf8")).toContain("<ExceptionsPair");
  });
});
