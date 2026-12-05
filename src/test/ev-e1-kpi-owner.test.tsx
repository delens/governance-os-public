import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { createSeed, withDemoAdditions } from "@/domain/seed";
import { removeRoleFrom, roleItems } from "@/domain/engine/roles";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "kpis" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/configure", useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as ConfigureRoute } from "@/routes/configure";

const show = (R: unknown) => { const C = (R as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(cleanup);

describe("evening E1: measures have an owner", () => {
  it("every Halvard measure has an owner role that exists", () => {
    const m = createSeed();
    expect(m.kpis.every((k) => k.ownerRoleId && m.roles.some((r) => r.id === k.ownerRoleId))).toBe(true);
  });
  it("a saved demo without owners picks them up; one with any owner set is left alone", () => {
    const old = createSeed();
    old.kpis.forEach((k) => { delete k.ownerRoleId; });
    expect(withDemoAdditions(old).kpis[0]!.ownerRoleId).toBe(createSeed().kpis[0]!.ownerRoleId);
    const kept = createSeed();
    kept.kpis.forEach((k) => { delete k.ownerRoleId; });
    kept.kpis[0]!.ownerRoleId = null;
    expect(withDemoAdditions(kept).kpis[1]!.ownerRoleId).toBeUndefined();
  });
  it("the owner shows in the role's items and is cleared when the role is deleted, with registers too", () => {
    const m = createSeed();
    expect(roleItems(m, "r-dq-lead").some((i) => i.kind === "Measure")).toBe(true);
    removeRoleFrom(m, "r-dq-lead");
    expect(m.kpis.some((k) => k.ownerRoleId === "r-dq-lead")).toBe(false);
    removeRoleFrom(m, "r-records");
    expect(JSON.stringify(m.retentionRules)).not.toContain('"r-records"');
    // Decision rights keep their required role so the checks flag it.
    expect(m.decisionRights.every((d) => typeof d.ownerRoleId === "string")).toBe(true);
  });
  it("the measures table has an Owner column that edits in place", () => {
    show(ConfigureRoute);
    fireEvent.click(screen.getByRole("button", { name: "Table and quick edit" }));
    expect(screen.getByRole("columnheader", { name: "Owner" })).toBeTruthy();
  });
});
