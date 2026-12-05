import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as DesignRoute } from "@/routes/design";

const show = () => { const C = DesignRoute.options.component as () => ReactNode; return render(<C />); };
const phone = (on: boolean) => { window.matchMedia = ((q: string) => ({ matches: on && q.includes("max-width"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never; };
beforeEach(() => {
  page.search = { tab: "roles" }; localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(() => { cleanup(); phone(false); });

describe("night round B38: roles on a phone read first", () => {
  it("shows one line per role with holder, availability and body, flags gaps, and opens the editor", () => {
    phone(true);
    show();
    const rows = screen.getAllByTestId("role-phone-row");
    expect(rows.length).toBeGreaterThan(5);
    expect(screen.queryByRole("table")).toBeNull();
    const vacant = useGov.getState().model.roles.find((r) => !r.holder)!;
    const row = rows.find((r) => r.textContent!.includes(vacant.name))!;
    expect(row.textContent).toContain("Nobody named");
    expect(row.textContent).toMatch(/Vacant/);
    expect(within(row).getByRole("button", { name: `Remove ${vacant.name}` })).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: `Edit ${vacant.name}` }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("keeps the editable table on larger screens", () => {
    phone(false);
    show();
    expect(screen.queryAllByTestId("role-phone-row")).toHaveLength(0);
    expect(screen.getByRole("table")).toBeTruthy();
  });
});
