import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/dq-issues",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/dq-issues";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
const setPhone = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setPhone(false); });

describe("night round B23: data issues read as a list on a phone", () => {
  it("on a phone each issue is one row: title, id and data element, severity, stage, owner, deadline, Advance", () => {
    setPhone(true); show();
    const rows = screen.getAllByTestId("issue-phone-row");
    expect(rows.length).toBeGreaterThan(3);
    const first = rows[0]!;
    expect(first.textContent).toMatch(/DQ-\d+/);
    expect(within(first).getByRole("button", { name: /^Advance DQ-/ })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("tapping the title opens the issue", () => {
    setPhone(true); show();
    const first = screen.getAllByTestId("issue-phone-row")[0]!;
    fireEvent.click(within(first).getAllByRole("button")[0]!);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("on a larger screen the table stays", () => {
    setPhone(false); show();
    expect(screen.queryByTestId("issues-phone-list")).toBeNull();
    expect(screen.getAllByRole("table").length).toBeGreaterThan(0);
  });
});
