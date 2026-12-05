import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/overview",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as OverviewRoute } from "@/routes/overview";

const show = () => { const C = (OverviewRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D1: Start here shows the figures a CDO expects without a click", () => {
  it("shows six key figures including missions, roles and AI data rules", () => {
    show();
    const t = screen.getByTestId("overview-stats").textContent ?? "";
    for (const label of ["Model health", "with an owner", "data issues", "Mission coverage", "Roles with a person", "AI data rules in good shape"]) expect(t).toContain(label);
    expect(t).toMatch(/\d+%.*missions? weak|No weak mission/);
    expect(t).toMatch(/\d+ \/ \d+/);
  });
  it("lists the top weaknesses before the full dashboard is opened", () => {
    show();
    expect(screen.queryByTestId("full-dashboard")).toBeNull();
    const gaps = screen.getByTestId("overview-top-gaps");
    expect(gaps.textContent).toMatch(/All \d+/);
    expect(gaps.querySelectorAll("#gap-list li").length).toBe(3);
  });
  it("does not repeat the weakness list inside the full dashboard", () => {
    show();
    screen.getByRole("button", { name: /Show the full dashboard/ }).click();
    return Promise.resolve().then(() => {
      expect(screen.getAllByText("Top weaknesses").length).toBe(1);
    });
  });
});
