import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as Missions } from "@/routes/missions";
import { Route as Issues } from "@/routes/dq-issues";
import { Route as Simulate } from "@/routes/simulate";

const show = (R: { options: { component?: unknown } }) => { const C = R.options.component as () => ReactNode; return render(<C />); };
beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); page.search = {}; });
afterEach(cleanup);

describe("night round B31: keyboard reaches everything a mouse can", () => {
  it("a mission panel takes focus on Close and Escape closes it", () => {
    show(Missions);
    const name = useGov.getState().model ? screen.getAllByRole("button", { name: /^Open / })[0]! : null;
    fireEvent.click(name!);
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement?.textContent).toBe("Close");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("an issue on the board opens from its title button", () => {
    page.search = { tab: "board" };
    show(Issues);
    const first = useGov.getState().model.dqIssues.find((i) => i.stage !== "Closed")!;
    const btn = screen.getAllByRole("button", { name: first.title }).find((b) => b.className.includes("leading-snug"))!;
    fireEvent.click(btn);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("a stress-test scenario is chosen from its title button, which reports the choice", () => {
    show(Simulate);
    const titles = screen.getAllByRole("button", { pressed: false });
    const pick = titles[0]!;
    fireEvent.click(pick);
    expect(pick.getAttribute("aria-pressed")).toBe("true");
  });
});
