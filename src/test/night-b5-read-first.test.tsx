import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { stepFor, PHONE_STEP } from "@/lib/paging";
import { businessRules, technicalRules } from "@/domain/engine/dq";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

import { DqRulesTab } from "@/components/gov/DqRules";
import { Route as GlossaryRoute } from "@/routes/glossary";

beforeEach(() => {
  page.search = {}; page.navigate.mockReset();
  localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("night round B5: long lists start short on a phone", () => {
  it("caps the first page on a phone and keeps the list's own step on a large screen", () => {
    expect(stepFor(50, true)).toBe(PHONE_STEP);
    expect(stepFor(6, true)).toBe(6);
    expect(stepFor(50, false)).toBe(50);
  });
});

describe("night round B5: quality rules read first and edit in a drawer", () => {
  it("shows each business rule as a card with its facts, and no inline editors until Edit", () => {
    render(<DqRulesTab />);
    const m = useGov.getState().model;
    const biz = businessRules(m);
    const cards = screen.getAllByTestId("business-rule-row");
    expect(cards.length).toBe(Math.min(biz.length, 20));
    expect(screen.queryByLabelText(`Name of rule ${biz[0]!.id}`)).toBeNull();
    fireEvent.click(within(cards[0]!).getByRole("button", { name: `Edit ${biz[0]!.name}` }));
    expect(screen.getByLabelText(`Name of rule ${biz[0]!.id}`)).toBeTruthy();
  });
  it("names what a rule still lacks, including a rule nobody measures", () => {
    render(<DqRulesTab />);
    const gaps = screen.getAllByTestId("record-gaps").map((g) => g.textContent ?? "");
    expect(gaps.some((g) => g.includes("a technical rule that measures it"))).toBe(true);
    expect(screen.getAllByTestId("pass-manual").length).toBeGreaterThan(0);
  });
  it("lists technical rules the same way", () => {
    render(<DqRulesTab />);
    fireEvent.click(screen.getByRole("button", { name: /Technical rules/ }));
    const tech = technicalRules(useGov.getState().model);
    expect(screen.getAllByTestId("technical-rule-row").length).toBe(Math.min(tech.length, 20));
  });
});

describe("night round B5: controls and measures", () => {
  it("configure renders controls and KPIs without the wide edit tables", async () => {
    const src = (await import("node:fs")).readFileSync("src/routes/configure.tsx", "utf8");
    expect(src).not.toContain("StackTable");
    expect(src).toContain('testId="control-row"');
    expect(src).toContain('testId="kpi-row"');
  });
});

describe("night round B5: glossary is compact", () => {
  it("shows a letter bar and folds the longer explanation", () => {
    const C = GlossaryRoute.options.component as () => ReactNode;
    render(<C />);
    expect(screen.getByRole("navigation", { name: "Jump to a letter" })).toBeTruthy();
    const entries = screen.getAllByTestId("glossary-entry");
    expect(entries.length).toBeGreaterThan(10);
    expect(entries[0]!.querySelector("details")?.open).toBe(false);
  });
});
