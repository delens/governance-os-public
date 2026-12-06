import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { pluralKind } from "@/domain/engine/pack";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/pack",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as PackRoute } from "@/routes/pack";

const show = () => { const C = (PackRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("review-b R7: a pack a committee can decide from", () => {
  it("page one carries the cost, the decisions (exposure first, then the vacant seat) and the next 90 days", () => {
    show();
    expect(screen.getByTestId("pack-cost").textContent).toMatch(/Poor data quality costs an estimated €89,500 a month, down from €100,000 at .+, mostly .+\. The largest share sits with .+: €/);
    const items = [...screen.getByTestId("pack-section-1").querySelectorAll("ol.pack-decisions > li")].map((li) => li.textContent ?? "");
    expect(items[0]).toMatch(/Renew or close the exception/);
    const first = items.find((t) => /Fill the Supply Chain Data Owner seat/.test(t)) ?? "";
    expect(first).toMatch(/Fill the Supply Chain Data Owner seat/);
    expect(first).toMatch(/vacant with no backup and answers for .*1 master data entity/);
    expect(screen.getByTestId("pack-next90").querySelectorAll("li").length).toBeGreaterThan(0);
  });
  it("'what changed' defaults to the last closed period", () => {
    show();
    const t = screen.getByTestId("pack-since").textContent ?? "";
    expect(t).toMatch(/36 → 39/);
    expect(t).toMatch(/€100,000 → €89,500/);
  });
  it("names kinds in plain plurals", () => {
    expect(pluralKind("Master data entity", 2)).toBe("2 master data entities");
    expect(pluralKind("AI data rule", 1)).toBe("1 AI data rule");
  });
});

describe("review-b R8: regulatory risk on the pack, the matrix in an appendix", () => {
  it("shows the planted risks from the engines, red first where it matters", () => {
    show();
    const rows = screen.getAllByTestId("pack-risk-row");
    const text = rows.map((r) => `${r.getAttribute("data-light")} ${r.textContent}`).join("\n");
    expect(text).toMatch(/red Critical reports.*Certified on data below its minimum: .*Statutory accounts/);
    expect(text).toMatch(/red Report certification.*Board KPI pack/);
    expect(text).toMatch(/red Personal data \(GDPR\).*Analytics lake/);
    expect(text).toMatch(/red AI use/);
  });
  it("names the vacant seat and the unowned items in the body; the matrix sits in the appendix", () => {
    show();
    expect(screen.getByTestId("pack-uncovered").textContent).toMatch(/Supply Chain Data Owner \(vacant\)/);
    expect(screen.getByTestId("pack-appendix").querySelector("[data-testid='pack-matrix']")).toBeTruthy();
  });
});
