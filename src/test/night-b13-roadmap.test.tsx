import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { ninetyDayPlan } from "@/domain/engine/ninety-day-plan";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as RoadmapRoute } from "@/routes/roadmap";

const show = () => { const C = RoadmapRoute.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => cleanup());

describe("night round B13: the 90-day plan is scannable", () => {
  it("each window shows three items, the rest on 'Show all' and always on paper", () => {
    show();
    const plan = ninetyDayPlan(useGov.getState().model);
    expect(screen.getAllByTestId("plan-item")).toHaveLength(plan.length);
    for (const w of screen.getAllByTestId("plan-window")) {
      const items = within(w).queryAllByTestId("plan-item");
      const hidden = items.filter((x) => x.className.includes("hidden print:block"));
      expect(items.length - hidden.length).toBe(Math.min(3, items.length));
      if (items.length > 3) {
        fireEvent.click(within(w).getByRole("button", { name: `Show all ${items.length}` }));
        expect(within(w).queryAllByTestId("plan-item").filter((x) => x.className.includes("hidden print:block"))).toHaveLength(0);
      }
    }
  });
});
