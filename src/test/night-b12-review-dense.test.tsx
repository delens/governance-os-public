import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { findWeaknesses } from "@/domain/engine/validation";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as ValidateRoute } from "@/routes/validate";

const show = () => { const C = ValidateRoute.options.component as () => ReactNode; return render(<C />); };
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => cleanup());

describe("night round B12: Review reads as a triage list", () => {
  it("each finding shows its title and fix; evidence and impact fold under 'Why it matters'", () => {
    show();
    const rows = screen.getAllByTestId("finding-compact");
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) {
      expect(r.textContent).toMatch(/Fix:/);
      const why = r.querySelector("details[data-testid='finding-why']") as HTMLDetailsElement;
      expect(why).toBeTruthy();
      expect(why.open).toBe(false);
      expect(why.textContent).toMatch(/Impact:/);
      expect(why.className).toContain("print:hidden");
      expect(r.querySelector(".print\\:block")?.textContent).toMatch(/Impact:/);
    }
  });
  it("Halvard stays deliberately messy: the same findings as before", () => {
    const ws = findWeaknesses(useGov.getState().model);
    expect(ws.length).toBe(50);
  });
});
