import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/registers",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as RRoute } from "@/routes/registers";

const show = () => { const C = (RRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

import { registerGapCounts, masterGaps, flowContractGaps } from "@/domain/engine/register-gaps";
import { masterEntities } from "@/domain/engine/registers";

describe("day round D6: each register shows how many entries still need work", () => {
  it("counts entries to complete per register with the same checks the cards use", () => {
    const m = useGov.getState().model;
    const c = registerGapCounts(m);
    expect(c.master).toBe(masterEntities(m).filter((e) => masterGaps(m, e).length).length);
    expect(c.master).toBeGreaterThan(0);
    expect(flowContractGaps(undefined, true)).toEqual(["a contract for this critical flow"]);
    expect(flowContractGaps(undefined, false)).toEqual([]);
  });
  it("puts a red count on registers with gaps and a one-line total under the tabs", () => {
    show();
    const total = Object.values(registerGapCounts(useGov.getState().model)).reduce((a, b) => a + b, 0);
    expect(screen.getAllByTestId("register-gap-count").length).toBeGreaterThan(0);
    expect(screen.getByTestId("register-gap-summary").textContent).toContain(`${total} entries have something to complete`);
    expect(screen.getByText(/Data contracts \(\d+\/\d+\)/)).toBeTruthy();
  });
});
