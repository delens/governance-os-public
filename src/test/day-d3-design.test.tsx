import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/design",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as DesignRoute } from "@/routes/design";

const show = () => { const C = (DesignRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D3: the operating model leads with its key figures", () => {
  it("shows model, bodies, roles held, roles without a backup and owned critical data", () => {
    show();
    const t = screen.getByTestId("design-facts").textContent ?? "";
    const m = useGov.getState().model;
    expect(t).toContain("Organisation model");
    expect(t).toContain(`Governance bodies${m.bodies.length}`);
    expect(t).toMatch(/Roles with a person\d+ \/ \d+/);
    expect(t).toContain("Roles without a backup");
    expect(t).toMatch(/Critical data with an owner\d+ \/ 30\d+ without an owner/);
  });
});
