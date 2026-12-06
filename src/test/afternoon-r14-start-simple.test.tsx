import type { ReactNode } from "react";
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
beforeEach(() => {
  localStorage.clear();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("Start here, simplified", () => {
  it("a fresh own model shows the names, one next step and a three-step strip, nothing else", () => {
    useGov.getState().startOwn();
    show();
    expect(screen.getByLabelText("Company name")).toBeTruthy();
    expect(screen.getByTestId("path-strip").querySelectorAll("li").length).toBe(3);
    expect(screen.queryByText("Your checklist")).toBeNull();
    expect(screen.queryByTestId("checklist-toggle")).toBeNull();
    expect(screen.queryByText(/Your dashboard fills in after a short check/)).toBeNull();
    expect(screen.queryByText("Load the demo")).toBeNull();
    expect(screen.getByRole("button", { name: "Switch model" })).toBeTruthy();
    expect(screen.queryAllByRole("link", { name: /Assess your own company/ }).length).toBe(0);
    expect(screen.getByTestId("start-import-link")).toBeTruthy();
  });
  it("Switch model reveals the demo and the completed example", () => {
    useGov.getState().startOwn();
    show();
    fireEvent.click(screen.getByRole("button", { name: "Switch model" }));
    expect(screen.getByRole("button", { name: "Load the demo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Load a fully completed example" })).toBeTruthy();
  });
  it("the demo offers three equal ways in behind Switch model, with the open one marked (review C U3)", () => {
    useGov.getState().resetDemo();
    show();
    expect(screen.queryByTestId("start-choices")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Switch model" }));
    const tiles = screen.getByTestId("start-choices").querySelectorAll("li");
    expect(tiles.length).toBe(3);
    expect(tiles[0]!.textContent).toContain("Open now");
    expect(screen.getByRole("button", { name: "Load a fully completed example" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start an empty model" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Take the 3-minute check" }).getAttribute("href")).toBe("/try");
  });
  it("the demo shows three numbers and keeps the checklist behind a toggle", () => {
    useGov.getState().resetDemo();
    show();
    expect(screen.getByText("Model health")).toBeTruthy();
    expect(screen.queryByText("Maturity")).toBeNull();
    expect(screen.queryByText("Last stress-test")).toBeNull();
    expect(screen.getByTestId("path-strip").querySelectorAll("li").length).toBe(3);
    expect(screen.queryByText("Your checklist")).toBeNull();
    fireEvent.click(screen.getByTestId("checklist-toggle"));
    expect(screen.getByText("Your checklist")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show the full dashboard" }));
    expect(screen.getByText("Maturity")).toBeTruthy();
    expect(screen.getByText("Last stress-test")).toBeTruthy();
  });
});
