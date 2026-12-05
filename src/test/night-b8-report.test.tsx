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
import { Route as ReportRoute } from "@/routes/report";

const show = () => { const C = ReportRoute.options.component as () => ReactNode; return render(<C />); };
const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
  window.matchMedia = ((q: string) => ({ matches: w < 768, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setWidth(1024); });

describe("night round B8: the report is easy to move around", () => {
  it("has jump links to all nine sections", () => {
    setWidth(1024); show();
    const nav = screen.getByRole("navigation", { name: "Report contents" });
    expect(within(nav).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `#report-s${n}`));
  });
  it("on a large screen every section is open", () => {
    setWidth(1024); show();
    expect(document.querySelectorAll("[data-testid^='report-section-'] h2 button")).toHaveLength(0);
  });
  it("on a phone sections 2 to 9 fold behind a summary and open on tap; print still shows them", () => {
    setWidth(390); show();
    const s5 = screen.getByTestId("report-section-5");
    const btn = within(s5).getByRole("button", { expanded: false });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(btn.textContent).toMatch(/red, \d+ amber, \d+ open issue/);
    const body = s5.querySelector("h2 + div")!;
    expect(body.className).toContain("hidden");
    expect(body.className).toContain("print:block");
    fireEvent.click(btn);
    expect(s5.querySelector("h2 + div")!.className).not.toContain("hidden");
    expect(within(screen.getByTestId("report-section-1")).queryByRole("button", { expanded: false })).toBeNull();
  });
});
