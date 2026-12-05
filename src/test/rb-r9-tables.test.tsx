import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
let search: Record<string, string> = { tab: "kpis" };
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => search, useNavigate: () => vi.fn() }),
  useRouterState: () => "/configure",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as ConfigureRoute } from "@/routes/configure";
import { Route as CatalogRoute } from "@/routes/catalog";

const show = (R: unknown) => { const C = (R as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("review-b R9: compact tables next to the cards", () => {
  it("measures switch to a table with target, previous and change, and the target edits in place", () => {
    search = { tab: "kpis" };
    show(ConfigureRoute);
    fireEvent.click(screen.getByRole("button", { name: "Table and quick edit" }));
    const rows = screen.getAllByTestId("kpi-table-row");
    expect(rows.length).toBe(useGov.getState().model.kpis.length);
    const k = useGov.getState().model.kpis.find((x) => !x.metric) ?? useGov.getState().model.kpis[0]!;
    const input = screen.getByLabelText(`Target of ${k.name}`) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "77" } }); fireEvent.blur(input);
    expect(useGov.getState().model.kpis.find((x) => x.id === k.id)!.target).toBe(77);
    expect(localStorage.getItem("govos:view:kpis")).toBe("table");
  });
  it("systems show NIS2 and recovery as columns", () => {
    search = { tab: "systems" };
    show(CatalogRoute);
    expect(screen.getAllByTestId("system-nis2").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("system-recovery").length).toBeGreaterThan(0);
  });
});
