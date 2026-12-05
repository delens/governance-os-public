import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as ReportRoute } from "@/routes/report";

const show = () => { const C = ReportRoute.options.component as () => ReactNode; return render(<C />); };
const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
  window.matchMedia = ((q: string) => ({ matches: w < 768, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setWidth(1024); });

describe("night round B19: long report tables show five rows on screen, every row on paper", () => {
  it("AI usage rules show the first five rows; the rest are print-only until Show all", () => {
    setWidth(1024); show();
    const s7 = screen.getByTestId("report-section-7");
    const rows = s7.querySelectorAll("tbody tr");
    expect(rows.length).toBeGreaterThan(5);
    const over = s7.querySelectorAll("tbody tr[data-over]");
    expect(over.length).toBe(rows.length - 5);
    over.forEach((r) => { expect(r.className).toContain("hidden"); expect(r.className).toContain("print:table-row"); });
    fireEvent.click(within(s7).getByTestId("report-show-all"));
    expect(s7.querySelectorAll("tbody tr[data-over]")).toHaveLength(0);
    expect(within(s7).getByTestId("report-show-all").textContent).toMatch(/Show first 5/);
  });
  it("short tables have no Show all button", () => {
    setWidth(1024); show();
    expect(within(screen.getByTestId("report-section-8")).queryByTestId("report-show-all")).toBeNull();
  });
  it("on a phone the capped table shows five cards", () => {
    setWidth(390); show();
    const s7 = screen.getByTestId("report-section-7");
    expect(within(s7).getByTestId("report-cards").children).toHaveLength(5);
  });
});

describe("night round B19: summary tables stay whole", () => {
  it("missions and registers are never capped", () => {
    setWidth(1024); show();
    for (const n of [1, 6]) expect(within(screen.getByTestId(`report-section-${n}`)).queryByTestId("report-show-all")).toBeNull();
  });
});
