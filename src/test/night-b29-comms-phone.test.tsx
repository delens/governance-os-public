import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/change",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/change";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
const setPhone = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setPhone(false); });

describe("night round B29: adoption on a phone", () => {
  it("each communication is one row: audience, message, channel and cadence, owner, status picker", () => {
    setPhone(true); show();
    const list = screen.getByTestId("comms-phone-list");
    const n = useGov.getState().model.commsPlan.length;
    expect(list.children).toHaveLength(n);
    const first = useGov.getState().model.commsPlan[0]!;
    expect(within(list).getByRole("combobox", { name: `Status of ${first.audience}` })).toBeTruthy();
  });
  it("the two figures sit side by side on every screen", () => {
    setPhone(true); show();
    expect(screen.getByTestId("adoption-stats").className).toContain("grid-cols-2");
  });
  it("larger screens keep the table", () => {
    setPhone(false); show();
    expect(screen.queryByTestId("comms-phone-list")).toBeNull();
  });
});

describe("night round B29: figures sit side by side on phones", () => {
  it("Responsible use shows its three figures in one row; figure cards are tighter on phones", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/routes/protect.tsx", "utf8")).toContain('<div className="grid grid-cols-3 gap-2 sm:gap-3" data-testid="protect-stats">');
    expect(readFileSync("src/components/gov/ui.tsx", "utf8")).toContain('<Card><CardContent className="p-3 sm:p-5 sm:pt-0">');
  });
});
