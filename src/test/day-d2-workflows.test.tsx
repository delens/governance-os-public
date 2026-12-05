import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "workflows" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/configure",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as ConfigureRoute } from "@/routes/configure";

const show = () => { const C = (ConfigureRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D2: workflows show their state at a glance", () => {
  it("summarises workflows, steps and gaps above the list", () => {
    show();
    const t = screen.getByTestId("workflow-summary").textContent ?? "";
    expect(t).toMatch(/Workflows\d+ · \d+ steps/);
    for (const k of ["With a critical issue", "Steps with a vacant owner", "Steps with no escalation", "Over the compliance window"]) expect(t).toContain(k);
  });
  it("gives each workflow its steps, end-to-end hours and issues, with a legend for the dots", () => {
    show();
    const items = screen.getAllByTestId("workflow-item");
    expect(items.length).toBe(useGov.getState().model.workflows.length);
    for (const i of items) expect(i.textContent).toMatch(/\d+ steps? · \d+h · (\d+ issues?|no issues)/);
    expect(screen.getByTestId("workflow-legend").textContent).toMatch(/Critical issue.*To review.*Clear/);
  });
  it("lays the steps out without a sideways scroller", () => {
    show();
    expect(screen.getAllByTestId("workflow-step").length).toBeGreaterThan(0);
    expect(document.querySelector(".min-w-max")).toBeNull();
  });
});
