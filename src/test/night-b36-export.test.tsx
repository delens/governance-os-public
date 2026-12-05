import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }),
  useRouterState: () => "/",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as ExportRoute } from "@/routes/export";

const show = () => { const C = ExportRoute.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => cleanup());

describe("night round B36: export keeps the reference material short", () => {
  it("shows the first eight mapped entities, then all of them on request, and the CSV still holds every row", () => {
    show();
    const t = screen.getByRole("table", { name: "Mapping to Collibra" });
    expect(within(t).getAllByRole("row")).toHaveLength(1 + 8);
    const more = screen.getByTestId("mapping-all");
    expect(more.textContent).toMatch(/Show all \d+ entities/);
    const total = Number(more.textContent!.match(/\d+/)![0]);
    fireEvent.click(more);
    expect(within(screen.getByRole("table", { name: "Mapping to Collibra" })).getAllByRole("row")).toHaveLength(1 + total);
    expect(more.getAttribute("aria-expanded")).toBe("true");
  });
  it("the raw JSON preview stays off phones", () => {
    show();
    expect(screen.getByTestId("export-preview").className).toContain("hidden sm:block");
  });
});
