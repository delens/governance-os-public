import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";
import { buildReport } from "@/domain/engine/report";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as PackRoute } from "@/routes/pack";

const show = () => { const C = PackRoute.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => cleanup());

describe("Lovable 5 Dec: board-ready committee pack", () => {
  it("opens with a cover and an executive summary listing up to five decisions", () => {
    show();
    const pack = screen.getByTestId("pack");
    const r = buildReport(useGov.getState().model);
    expect(within(pack).getByRole("heading", { level: 2, name: r.company })).toBeTruthy();
    expect(within(pack).getByText("Data governance committee pack")).toBeTruthy();
    const s1 = screen.getByTestId("pack-section-1");
    expect(s1.textContent).toMatch(/Executive summary/);
    expect(s1.querySelectorAll("ol.pack-decisions > li").length).toBeGreaterThan(0);
    expect(s1.querySelectorAll("ol.pack-decisions > li").length).toBeLessThanOrEqual(5);
  });
  it("only one page-level h1 (the page header); later sections start a printed page", () => {
    show();
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(screen.getByTestId("pack-section-2").className).toContain("print:break-before-page");
  });
  it("phone line per role names its items; matrix text is never below 12 px", () => {
    show();
    const row = screen.getAllByTestId("pack-matrix-row")[0]!;
    expect(row.textContent).toMatch(/: \d+ items:/);
    expect(readFileSync("src/routes/pack.tsx", "utf8")).not.toMatch(/text-\[1[01]px\]/);
  });
});
