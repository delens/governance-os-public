import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "systems" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/catalog",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as CRoute } from "@/routes/catalog";

const show = () => { const C = (CRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D12: systems show what data they hold and who runs them", () => {
  it("summarises the estate and names the custodian column correctly", () => {
    show();
    const m = useGov.getState().model;
    expect(screen.getByTestId("systems-summary").textContent).toMatch(new RegExp(`${m.systems.length} systems · \\d+ hold confidential or restricted data · \\d+ hold personal data`));
    expect(screen.getByRole("columnheader", { name: "Custodian" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Data it holds" })).toBeTruthy();
    expect(screen.getAllByText(/\d+ critical data elements?/).length).toBeGreaterThan(0);
  });
});
