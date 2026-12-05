import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { checkRaciRow } from "@/domain/engine/raci";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as DesignRoute } from "@/routes/design";

const show = () => { const C = DesignRoute.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => {
  page.search = { tab: "raci" }; localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("night round B39: who does what leads with the processes that need attention", () => {
  it("puts processes with a problem first, fully open, and folds the healthy ones to one line", () => {
    show();
    const m = useGov.getState().model;
    const bad = m.processes.filter((p) => checkRaciRow(m, p.id).issues.length > 0).length;
    expect(bad).toBeGreaterThan(0);
    const grid = screen.getAllByTestId(/^raci-card(-summary)?$/).filter((el) => !el.parentElement!.className.includes("hidden"));
    const kinds = grid.map((el) => el.getAttribute("data-testid"));
    expect(kinds.slice(0, Math.min(bad, kinds.length)).every((k) => k === "raci-card")).toBe(true);
    expect(kinds).toContain("raci-card-summary");
    const summary = screen.getAllByTestId("raci-card-summary")[0]!;
    expect(summary.textContent).toMatch(/A .+ · R /);
  });
  it("opens a folded process to change it and folds it back with Done", () => {
    show();
    const before = screen.getAllByTestId("raci-card-summary").length;
    const summary = screen.getAllByTestId("raci-card-summary")[0]!;
    fireEvent.click(within(summary).getByRole("button", { name: /Change who does what on/ }));
    expect(screen.getAllByTestId("raci-card-summary")).toHaveLength(before - 1);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getAllByTestId("raci-card-summary")).toHaveLength(before);
  });
});
