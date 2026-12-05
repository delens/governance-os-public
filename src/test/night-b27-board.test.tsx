import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: { tab: "board" } as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/dq-issues",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/dq-issues";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(cleanup);

describe("night round B27: the board's Closed column shows the latest three", () => {
  it("Closed shows three cards and its full count, with Show all", () => {
    show();
    const closed = useGov.getState().model.dqIssues.filter((i) => i.stage === "Closed").length;
    expect(closed).toBeGreaterThan(3);
    const toggle = screen.getByTestId("board-closed-toggle");
    expect(toggle.textContent).toBe(`Show all ${closed} closed`);
    const col = toggle.closest("div.rounded-lg")!;
    expect(col.querySelectorAll("[class*='hover:shadow-md']").length).toBe(3);
    fireEvent.click(toggle);
    expect(col.querySelectorAll("[class*='hover:shadow-md']").length).toBe(closed);
    expect(screen.getByTestId("board-closed-toggle").textContent).toBe("Show the latest 3");
  });
  it("board cards use 12 px text", () => {
    const s = readFileSync("src/routes/dq-issues.tsx", "utf8");
    expect(s).not.toMatch(/text-\[1[01]px\]/);
  });
});
