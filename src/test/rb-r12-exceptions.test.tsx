import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { createSeed, createBlankModel } from "@/domain/seed";
import { exceptionChecks, openExceptionsPastExpiry, policyExceptions } from "@/domain/engine/registers";
import { exceptionGaps, registerGapCounts } from "@/domain/engine/register-gaps";
import { exportExceptionsCsv } from "@/domain/engine/sheet-export";
import { applyRegister, previewRegister } from "@/domain/engine/register-import";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
const search: Record<string, string> = { tab: "exceptions" };
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => search, useNavigate: () => vi.fn() }),
  useRouterState: () => "/registers", useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as RegistersRoute } from "@/routes/registers";

const show = (R: unknown) => { const C = (R as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("review-b R12: policy exceptions register", () => {
  it("Halvard has three exceptions on the Policy exception process: one in date, one past its end date, one waiting", () => {
    const m = createSeed();
    const xs = policyExceptions(m);
    expect(xs).toHaveLength(3);
    expect(xs.every((x) => x.processId === "p-policy")).toBe(true);
    expect(openExceptionsPastExpiry(m)).toHaveLength(1);
    expect(xs.filter((x) => exceptionChecks(x).includes("awaiting-approval"))).toHaveLength(1);
    // The expired one and the one waiting for a decision count as open in the register (review C, N2); fields are all filled.
    expect(xs.filter((x) => exceptionGaps(x).length > 0).map((x) => x.status).sort()).toEqual(["approved", "requested"]);
    expect(registerGapCounts(m).exceptions).toBe(2);
    expect(JSON.stringify(xs).toLowerCase()).not.toMatch(new RegExp(["ba", "nk"].join("")));
  });
  it("flags self-approval, approval without approver, no end date and over a year; closed ones need nothing", () => {
    const base = policyExceptions(createSeed())[0]!;
    expect(exceptionChecks({ ...base, approverRoleId: base.requesterRoleId })).toContain("self-approved");
    expect(exceptionChecks({ ...base, approverRoleId: null })).toContain("approved-without-approver");
    expect(exceptionChecks({ ...base, expiresOn: "" })).toContain("no-end-date");
    expect(exceptionChecks({ ...base, requestedOn: "2026-01-01", expiresOn: "2027-06-01" })).toContain("over-a-year");
    expect(exceptionChecks({ ...base, status: "closed", expiresOn: "2020-01-01" })).toEqual([]);
  });
  it("exports and imports through the same columns", () => {
    const csv = exportExceptionsCsv(createSeed());
    expect(csv).toContain("Exception,Policy,Requester,Reason,Requested on,Expires on,Residual risk,Approver,Status");
    const m = createBlankModel();
    m.roles = structuredClone(createSeed().roles);
    const p = previewRegister(m, "exceptions", csv.replace(/^\uFEFF/, ""));
    expect(p.items).toHaveLength(3);
    applyRegister(m, p);
    const back = policyExceptions(m);
    expect(back.map((x) => x.status).sort()).toEqual(["approved", "approved", "requested"]);
    expect(back.find((x) => x.status === "requested")!.approverRoleId).toBeNull();
  });
  it("shows on the Registers page with its checks", () => {
    show(RegistersRoute);
    expect(screen.getAllByTestId("exception-row")).toHaveLength(3);
    expect(screen.getByTestId("exception-checks").textContent).toContain("1 past the end date");
  });
});
