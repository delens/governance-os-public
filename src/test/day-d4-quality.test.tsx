import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/dq-issues",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as QRoute } from "@/routes/dq-issues";

const show = () => { const C = (QRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("day round D4: Quality leads with the figures a CDO asks for", () => {
  it("shows open issues with severity mix, deadlines, owners, cost and time to close", () => {
    show();
    const t = screen.getByTestId("quality-figures").textContent ?? "";
    const m = useGov.getState().model;
    const open = m.dqIssues.filter((i) => i.stage !== "Closed");
    expect(t).toContain(`Open issues${open.length}`);
    expect(t).toMatch(/\d+ critical, \d+ high/);
    expect(t).toMatch(/Past the deadline\d+/);
    expect(t).toMatch(/Open with no owner\d+/);
    expect(t).toMatch(/Cost while open€[\d,]+per month/);
    expect(t).toMatch(/Closed\d+median \d+ days? from logged to closed/);
  });
});
