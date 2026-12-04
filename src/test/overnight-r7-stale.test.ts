import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_EDITION, demoIsStale, markDemoCurrent, noteDemoBaseline } from "../lib/demo-freshness";

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe("stale demo detection", () => {
  it("a first visit starts on the current demo: no banner", () => {
    noteDemoBaseline();
    localStorage.setItem("govos-state-v1", "{}");
    expect(demoIsStale(true)).toBe(false);
    expect(localStorage.getItem("govos-demo-edition")).toBe(DEMO_EDITION);
  });
  it("a demo saved before this edition is stale until refreshed or kept", () => {
    localStorage.setItem("govos-state-v1", "{}");
    noteDemoBaseline();
    expect(demoIsStale(true)).toBe(true);
    markDemoCurrent();
    expect(demoIsStale(true)).toBe(false);
  });
  it("an older edition marker is stale too", () => {
    localStorage.setItem("govos-state-v1", "{}");
    localStorage.setItem("govos-demo-edition", "2026-11-01");
    expect(demoIsStale(true)).toBe(true);
  });
  it("own models and cloud workspaces never show it", () => {
    localStorage.setItem("govos-state-v1", "{}");
    expect(demoIsStale(false)).toBe(false);
  });
});

describe("wiring", () => {
  const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it("reset marks the demo current; the baseline is noted before rehydrate; the shell offers refresh and keep", () => {
    expect(src("src/store/model.ts")).toContain("resetDemo: () => { markDemoCurrent(); set({ model: createSeed() }); }");
    expect(src("src/routes/__root.tsx")).toContain("noteDemoBaseline(); void useGov.persist.rehydrate();");
    const shell = src("src/components/gov/AppShell.tsx");
    expect(shell).toContain('data-testid="stale-demo"');
    expect(shell).toContain("Refresh demo data");
    expect(shell).toContain("Keep my copy");
    expect(shell).toContain('plan === "demo" && !own && !user');
  });
});
