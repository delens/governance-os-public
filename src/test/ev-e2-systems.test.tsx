import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "systems" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/catalog", useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as CatalogRoute } from "@/routes/catalog";

const show = (R: unknown) => { const C = (R as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("evening E2: systems table edits product, classification and personal data in place", () => {
  it("has the columns and saves the product", () => {
    show(CatalogRoute);
    for (const h of ["Product", "Classification", "Data it holds", "NIS2", "Recovery tested"]) expect(screen.getByRole("columnheader", { name: h })).toBeTruthy();
    const s = useGov.getState().model.systems[0]!;
    const input = screen.getByLabelText(`Product of ${s.name}`) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Example ERP 9" } }); fireEvent.blur(input);
    expect(useGov.getState().model.systems[0]!.tech).toBe("Example ERP 9");
    expect(screen.getAllByTestId("system-classification").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("system-personal").length).toBeGreaterThan(0);
  });
});
