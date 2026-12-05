import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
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

describe("night round B34: the operating model page says what is on it", () => {
  it("lists the four sections with their counts and every link lands on a section", () => {
    const m = createSeed(); useGov.setState({ model: m });
    page.search = { tab: "model" };
    show();
    const nav = screen.getByTestId("design-jump");
    const links = within(nav).getAllByRole("link");
    expect(links).toHaveLength(4);
    for (const a of links) expect(document.getElementById(a.getAttribute("href")!.slice(1))).not.toBeNull();
    const unowned = m.cdes.filter((c) => !c.ownerRoleId || isVacant(getRole(m, c.ownerRoleId))).length;
    expect(links[3]!.textContent).toContain(`${unowned} without an owner`);
    expect(links[2]!.textContent).toContain(`${m.roles.length} roles`);
    expect(nav.className).toContain("md:flex");
    expect(nav.className).toContain("hidden");
  });
});
