import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/report",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as RRoute } from "@/routes/report";

const show = () => { const C = (RRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D10: the steering report summary covers people, controls and measures", () => {
  it("shows roles, controls working, measures on target and past-deadline issues", () => {
    show();
    const t = screen.getByTestId("report").textContent ?? "";
    expect(t).toMatch(/Roles with a person\d+ \/ \d+/);
    expect(t).toMatch(/Controls working\d+ \/ \d+\d+ with findings/);
    expect(t).toMatch(/Measures on target\d+ \/ \d+\d+ off target/);
    expect(t).toMatch(/Past the deadline\d+open issues past their deadline/);
  });
});
