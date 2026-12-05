import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "rights" }), useNavigate: () => vi.fn() }),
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

describe("day round D13: decision rights show who holds them and what needs attention", () => {
  it("summarises holders and escalation concentration and flags a vacant owner", () => {
    useGov.getState().edit((x) => { const r = x.roles.find((y) => y.id === x.decisionRights[0]!.ownerRoleId)!; r.holder = null; r.capacity = 0; });
    show();
    const t = screen.getByTestId("rights-summary").textContent ?? "";
    expect(t).toMatch(/\d+ decisions held by \d+ roles · [1-9]\d* needs? attention/);
    expect(t).toMatch(/most escalations go to .+ \(\d+\)/);
    expect(screen.getAllByTestId("right-flag")[0]!.textContent).toMatch(/Owner vacant/);
  });
});
