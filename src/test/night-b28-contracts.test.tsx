import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: { tab: "contracts" } as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/registers",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/registers";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(cleanup);

describe("night round B28: data contracts read first", () => {
  it("each hop is a read-first card with no inputs on the page", () => {
    show();
    const rows = screen.getAllByTestId("contract-row");
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows) expect(within(r).queryByRole("textbox")).toBeNull();
  });
  it("an agreed contract shows owners, freshness, version and rules as facts", () => {
    show();
    const agreed = screen.getAllByTestId("contract-row").find((r) => /Agreed/.test(r.textContent ?? ""))!;
    expect(agreed.textContent).toMatch(/Producer owner.*Consumer owner.*Fresh within.*Version.*Quality rules on delivery/);
    expect(agreed.querySelector("[data-testid=contract-terms]")!.textContent).toMatch(/Layout:.*Change notice:/);
  });
  it("a critical hop without a contract says what is missing; Edit opens the editor", () => {
    show();
    const none = screen.getAllByTestId("contract-row").find((r) => /Critical data/.test(r.textContent ?? "") && /No contract/.test(r.textContent ?? ""))!;
    expect(within(none).getByTestId("record-gaps").textContent).toMatch(/a contract for this critical flow/);
    fireEvent.click(within(none).getByRole("button", { name: /^Edit / }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(within(screen.getByRole("dialog")).getByRole("combobox", { name: /^Contract status / })).toBeTruthy();
  });
});
