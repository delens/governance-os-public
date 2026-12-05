import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "controls" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/configure",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as CRoute } from "@/routes/configure";

const show = () => { const C = (CRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

import { controlStatus, controlTestingSummary } from "@/domain/engine/control-testing";
import { buildNordvik } from "@/domain/examples/nordvik";
import { createBlankModel } from "@/domain/engine/from-answers";
import { withDemoAdditions } from "@/domain/seed";

describe("day round D8: controls show whether they work", () => {
  it("derives untested, overdue and result states from the last test and the frequency", () => {
    const base = { id: "x", name: "x", type: "detective" as const, ownerRoleId: "r", linkedProcessId: "p" };
    const now = Date.parse("2026-12-05");
    expect(controlStatus({ ...base, frequency: "Monthly" }, now).state).toBe("untested");
    expect(controlStatus({ ...base, frequency: "Monthly", lastTested: "2026-08-01", testResult: "effective" }, now).state).toBe("overdue");
    expect(controlStatus({ ...base, frequency: "Monthly", lastTested: "2026-11-20", testResult: "not effective" }, now).state).toBe("failing");
    expect(controlStatus({ ...base, frequency: "Annually", lastTested: "2026-03-01", testResult: "effective" }, now).state).toBe("effective");
  });
  it("gives Halvard realistic exceptions and the finished example a clean bill", () => {
    const h = controlTestingSummary(useGov.getState().model);
    expect(h.effective).toBeGreaterThan(h.partly + h.failing + h.overdue + h.untested);
    expect(h.failing + h.overdue).toBeGreaterThan(0);
    const n = controlTestingSummary(buildNordvik(createBlankModel()));
    expect(n.effective).toBe(buildNordvik(createBlankModel()).controls.length);
  });
  it("fills test dates into an older saved demo that has none", () => {
    const old = structuredClone(useGov.getState().model);
    for (const c of old.controls) { delete c.lastTested; delete c.testResult; }
    expect(withDemoAdditions(old).controls.some((c) => c.lastTested)).toBe(true);
  });
  it("shows the testing strip and a Last test fact on each control", () => {
    show();
    expect(screen.getByTestId("control-testing").textContent).toMatch(/Effective\d+of \d+.*Not tested yet/);
    expect(screen.getAllByTestId("control-row")[0]!.textContent).toMatch(/Last test/);
  });
});
