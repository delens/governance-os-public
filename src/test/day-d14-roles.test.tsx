import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "roles" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/design",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as DRoute } from "@/routes/design";

const show = () => { const C = (DRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D14: roles show staffing, cover and workload at a glance", () => {
  it("summarises filled, vacant, time available and the busiest role, and counts each role's items", () => {
    show();
    const t = screen.getByTestId("roles-summary").textContent ?? "";
    expect(t).toMatch(/\d+ of \d+ roles have a person/);
    expect(t).toMatch(/\d+ vacant/);
    expect(t).toMatch(/full-time equivalents of governance time/);
    expect(t).toMatch(/most responsibilities: .+ \(\d+\)/);
    expect(screen.getAllByTestId("role-load")[0]!.textContent).toMatch(/^\d+ items?$/);
  });
});
