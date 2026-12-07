import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/overview",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as OverviewRoute } from "@/routes/overview";

const show = () => { const C = (OverviewRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("review C U3: on the demo the gap and the figures lead", () => {
  it("the three ways in wait behind Switch model, above the biggest gap", () => {
    useGov.getState().resetDemo();
    show();
    expect(screen.queryByTestId("start-choices")).toBeNull();
    expect(screen.getByText("Biggest gap to close")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch model" }));
    expect(screen.getByTestId("start-choices").querySelectorAll("li").length).toBe(3);
  });
});

describe("review C U4: a new own model says what to put in first", () => {
  it("shows systems (or a CSV) and the roles, and drops a step once it is done", () => {
    useGov.getState().startOwn();
    show();
    const card = screen.getByTestId("first-steps");
    expect(card.textContent).toMatch(/Add your 3 main systems/);
    expect(card.querySelector('a[href="/import"]')).toBeTruthy();
    expect(card.textContent).toMatch(/Put names in the starter roles/);
    cleanup();
    useGov.getState().edit((m) => { m.roles.slice(0, 3).forEach((r, i) => { r.holder = `Person ${i}`; }); });
    show();
    expect(screen.getByTestId("first-step-roles").getAttribute("data-done")).toBe("true");
  });
  it("the demo and the finished example do not show it", () => {
    useGov.getState().resetDemo();
    show();
    expect(screen.queryByTestId("first-steps")).toBeNull();
  });
});

describe("review C U5: what goes to the committee is always in the menu", () => {
  it("Review, Committee pack and Report sit in an open group; AI data rules sits with the data", () => {
    const shell = readFileSync("src/components/gov/AppShell.tsx", "utf8");
    const committee = shell.slice(shell.indexOf("const COMMITTEE"), shell.indexOf("] as const;", shell.indexOf("const COMMITTEE")));
    for (const to of ["/validate", "/pack", "/report"]) expect(committee).toContain(`to: "${to}"`);
    const data = shell.slice(shell.indexOf("const DATA"), shell.indexOf("] as const;", shell.indexOf("const DATA")));
    expect(data).toContain('to: "/ai-rules"');
    expect(shell).toContain("committeeItems.map((f) => <NavLink");
  });
});
