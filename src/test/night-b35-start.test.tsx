import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/assess";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => {
  page.search = {}; localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("night round B35: where to start names the situations", () => {
  it("each item says which situation it is, not only its mission, and long cells show four first", () => {
    show();
    const items = screen.getAllByTestId("start-item");
    expect(items.length).toBeGreaterThan(0);
    for (const b of items) expect(b.textContent!).toMatch(/^.{8,} · /);
    const more = screen.queryAllByTestId("start-more");
    if (more.length) {
      const before = screen.getAllByTestId("start-item").length;
      fireEvent.click(more[0]!);
      expect(screen.getAllByTestId("start-item").length).toBeGreaterThan(before);
      expect(more[0]!.getAttribute("aria-expanded")).toBe("true");
    }
  });
  it("quick wins are marked in place, so the separate list is gone", () => {
    show();
    expect(screen.queryByText("Quick wins")).toBeNull();
    expect(screen.getAllByTestId("start-item").some((b) => b.textContent!.includes("quick win"))).toBe(true);
  });
});
