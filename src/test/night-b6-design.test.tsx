import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";
import { getRole, isVacant } from "@/domain/engine/helpers";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as DesignRoute } from "@/routes/design";

const show = () => { const C = DesignRoute.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => {
  page.search = {}; localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("night round B6: critical data ownership puts the gaps first", () => {
  it("lists elements without an owner first and shows 20 at a time", () => {
    const m = createSeed(); useGov.setState({ model: m });
    page.search = { tab: "model" };
    show();
    const rows = [...document.getElementById("cde-ownership")!.querySelectorAll("tbody tr")];
    expect(rows.length).toBe(Math.min(20, m.cdes.length));
    const unowned = m.cdes.filter((c) => !c.ownerRoleId || isVacant(getRole(m, c.ownerRoleId)));
    expect(unowned.length).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(unowned.length, 20); i++) expect(rows[i]!.textContent).toContain("No owner");
  });
});

describe("night round B6: the RACI table reads without tilting your head", () => {
  it("angles the role names and hides roles with no letter until asked", async () => {
    const m = createSeed(); useGov.setState({ model: m });
    page.search = { tab: "raci" };
    show();
    fireEvent.click(screen.getByRole("button", { name: "All roles table" }));
    const used = new Set(Object.values(m.raci).flatMap((row) => Object.entries(row ?? {}).filter(([, v]) => v).map(([id]) => id)));
    expect(screen.getAllByTestId("raci-role-header").length).toBe(used.size);
    const src = (await import("node:fs")).readFileSync("src/routes/design.tsx", "utf8");
    expect(src).not.toContain("vertical-rl");
    if (used.size < m.roles.length) {
      fireEvent.click(screen.getByTestId("raci-show-unused"));
      expect(screen.getAllByTestId("raci-role-header").length).toBe(m.roles.length);
    }
  });
});
