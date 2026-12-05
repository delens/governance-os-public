import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: "kpis" }), useNavigate: () => vi.fn() }),
  useRouterState: () => "/configure",
  useNavigate: () => vi.fn(),
  Link: ({ children, to, "data-testid": tid }: { children: ReactNode; to: string; "data-testid"?: string }) => <a href={to} data-testid={tid}>{children}</a>,
}));
vi.mock("@/lib/cloud/session", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ plan: "demo", user: null, createAndOpen: vi.fn() }) }));
import { Route as CRoute } from "@/routes/configure";

const show = () => { const C = (CRoute as unknown as { options: { component: () => ReactNode } }).options.component; return render(<C />); };
beforeEach(() => {
  localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

import { kpiRag } from "@/domain/engine/metrics";
import { buildBlueprint } from "@/domain/engine/blueprint";

describe("day round D9: measures at a glance, control tests in the blueprint", () => {
  it("summarises on, close and off target and lists off-target measures first", () => {
    show();
    const m = useGov.getState().model;
    const t = screen.getByTestId("kpi-summary").textContent ?? "";
    const red = m.kpis.filter((k) => kpiRag(m, k) === "red").length;
    expect(t).toContain(`Off target${red}of ${m.kpis.length}`);
    const rows = screen.getAllByTestId("kpi-row");
    const first = m.kpis.find((k) => rows[0]!.textContent?.includes(k.name))!;
    expect(kpiRag(m, first)).toBe("red");
    expect(screen.getAllByTestId("kpi-move")[0]!.textContent).toMatch(/(Better|Worse|No change) than before \(/);
  });
  it("carries each control's last test into the blueprint", () => {
    const md = buildBlueprint(useGov.getState().model).sections.map((s) => s.md).join("\n");
    expect(md).toContain("| Last test |");
    expect(md).toMatch(/last tests: \d+ effective/);
  });
});
