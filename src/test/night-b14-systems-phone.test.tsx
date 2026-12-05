import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "systems" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as CatalogRoute } from "@/routes/catalog";

const show = () => { const C = CatalogRoute.options.component as () => ReactNode; return render(<C />); };
const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
  window.matchMedia = ((q: string) => ({ matches: w < 768, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setWidth(1024); });

describe("night round B14: systems read on a phone", () => {
  it("each system is a readable line; Edit opens its fields", () => {
    setWidth(390); show();
    const list = screen.getByTestId("systems-phone-list");
    const first = useGov.getState().model.systems[0]!;
    expect(within(list).getByText(first.name)).toBeTruthy();
    expect(screen.queryByLabelText(`Layer of ${first.name}`)).toBeNull();
    fireEvent.click(within(list).getByRole("button", { name: `Edit ${first.name}` }));
    expect(screen.getByLabelText(`Layer of ${first.name}`)).toBeTruthy();
    expect(screen.getByLabelText(`Recovery tested for ${first.name}`)).toBeTruthy();
  });
  it("a large screen keeps the editable table", () => {
    setWidth(1024); show();
    expect(screen.queryByTestId("systems-phone-list")).toBeNull();
  });
  it("field help is at least 12 px", () => {
    expect(readFileSync("src/components/gov/help.tsx", "utf8")).toMatch(/function FieldHelp[\s\S]{0,120}text-xs leading-relaxed/);
  });
});
