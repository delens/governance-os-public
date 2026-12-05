import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as AiRoute } from "@/routes/ai-rules";

const show = () => { const C = AiRoute.options.component as () => ReactNode; return render(<C />); };
const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
  window.matchMedia = ((q: string) => ({ matches: w < 768, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setWidth(1024); });

describe("night round B11: AI data rules read in decision order", () => {
  it("the decisions come before the tool list, and the tools read first", () => {
    setWidth(1024); show();
    const html = document.body.innerHTML;
    expect(html.indexOf("What AI may use")).toBeLessThan(html.indexOf("Approved AI tools"));
    expect(screen.getByTestId("ai-tools-read")).toBeTruthy();
    expect(screen.queryByLabelText("New approved tool")).toBeNull();
    fireEvent.click(screen.getByTestId("ai-tools-edit"));
    expect(screen.getByLabelText("New approved tool")).toBeTruthy();
    expect(screen.queryByTestId("ai-tools-read")).toBeNull();
  });
  it("gaps show the high ones first, five at a time", () => {
    setWidth(1024); show();
    const gaps = screen.getAllByTestId("ai-gap");
    expect(gaps.length).toBe(5);
    const high = gaps.map((g) => /^high/i.test((g.textContent ?? "").trim()));
    expect(high[0]).toBe(true);
    expect(high).toEqual([...high].sort((a, b) => Number(b) - Number(a)));
    expect(screen.getByText(/Gaps to close \(\d+\)/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Show all|more/i }).length).toBeGreaterThan(0);
  });
  it("on a phone each source is a line with a decision picker, not a wide matrix", () => {
    setWidth(390); show();
    expect(screen.getByTestId("ai-rules-phone-list")).toBeTruthy();
    expect(screen.queryByRole("table", { name: "AI data rules matrix" })).toBeNull();
    const n = (useGov.getState().model.aiRules ?? []).length;
    expect(screen.getAllByRole("combobox", { name: /^Decision for / })).toHaveLength(n);
  });
});
