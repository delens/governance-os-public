import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

import { Route as DqRoute } from "@/routes/dq-issues";

const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };

beforeEach(() => {
  page.search = {}; page.navigate.mockReset();
  localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("review round B4: the issue table puts what is due first", () => {
  it("lists open issues by deadline and folds the closed ones away", () => {
    show(DqRoute);
    const m = useGov.getState().model;
    const open = m.dqIssues.filter((i) => i.stage !== "Closed").sort((a, b) => Date.parse(a.slaDue) - Date.parse(b.slaDue));
    const closed = m.dqIssues.filter((i) => i.stage === "Closed");
    const ids = () => screen.getAllByRole("row").slice(1).map((r) => r.querySelector("td")?.textContent);
    expect(ids()).toEqual(open.map((i) => i.id));
    const toggle = screen.getByTestId("toggle-closed");
    expect(toggle.textContent).toBe(`Show ${closed.length} closed issues`);
    fireEvent.click(toggle);
    expect(ids()).toHaveLength(open.length + closed.length);
    expect(screen.getByTestId("toggle-closed").textContent).toBe("Hide closed issues");
  });
  it("opens an issue from its title with the keyboard-reachable button", () => {
    show(DqRoute);
    const first = useGov.getState().model.dqIssues.filter((i) => i.stage !== "Closed").sort((a, b) => Date.parse(a.slaDue) - Date.parse(b.slaDue))[0]!;
    fireEvent.click(screen.getByRole("button", { name: first.title }));
    expect(screen.getAllByText(first.title).length).toBeGreaterThan(1);
  });
});

describe("one main landmark", () => {
  it("the sidebar inset is not a second <main>", async () => {
    const src = (await import("node:fs")).readFileSync("src/components/ui/sidebar.tsx", "utf8");
    const inset = src.slice(src.indexOf("const SidebarInset"), src.indexOf('SidebarInset.displayName'));
    expect(inset).not.toContain("<main");
  });
});
