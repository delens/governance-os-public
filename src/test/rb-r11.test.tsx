import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/", useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as OverviewRoute } from "@/routes/overview";
import { readFileSync } from "node:fs";

const show = (R: unknown) => { const C = (R as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("review-b R11", () => {
  it("a new own model with no answers still shows starting numbers", () => {
    useGov.getState().startOwn();
    show(OverviewRoute);
    const s = screen.getByTestId("overview-starting");
    expect(s.textContent).toContain("Critical data elements");
    expect(s.textContent).toContain("Quality rules");
  });
  it("folded RACI cards name who is consulted and who is told", () => {
    const src = readFileSync("src/routes/design.tsx", "utf8");
    expect(src).toContain('data-testid="raci-summary-c"');
    expect(src).toContain('data-testid="raci-summary-i"');
    expect(src).not.toMatch(/\$\{c\} consulted/);
  });
});
