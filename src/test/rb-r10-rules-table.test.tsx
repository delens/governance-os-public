import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { DqRulesTab } from "@/components/gov/DqRules";
import { businessRules, ruleBands } from "@/domain/engine/dq";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn(), useRouterState: () => "/dq-issues", Link: ({ children }: { children: unknown }) => children }));

beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("review-b R10: business rules as a table with quick edit", () => {
  it("lists every business rule with thresholds, pass rate, technical rules, cost and critical data", () => {
    render(<DqRulesTab />);
    fireEvent.click(screen.getByRole("button", { name: "Table and quick edit" }));
    const m = useGov.getState().model;
    const biz = businessRules(m);
    expect(screen.getAllByTestId("rules-table-row").length).toBe(Math.min(biz.length, 20));
    const r = biz[0]!;
    const t = screen.getByLabelText(`Target % for ${r.name}`) as HTMLInputElement;
    expect(Number(t.value)).toBe(ruleBands(r).target);
    fireEvent.change(t, { target: { value: "99.5" } }); fireEvent.blur(t);
    expect(useGov.getState().model.dqRules.find((x) => x.id === r.id)!.target).toBe(99.5);
    const c = screen.getByLabelText(`Cost per month of ${r.name}`) as HTMLInputElement;
    fireEvent.change(c, { target: { value: "1200" } }); fireEvent.blur(c);
    expect(useGov.getState().model.dqRules.find((x) => x.id === r.id)!.costPerMonth).toBe(1200);
    expect(localStorage.getItem("govos:view:dq-rules")).toBe("table");
  });
});
