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

describe("night round B16: platform mapping one catalogue at a time", () => {
  it("shows three columns for the picked platform and switches", () => {
    show();
    const t = screen.getByRole("table", { name: "Mapping to Collibra" });
    expect(within(t).getAllByRole("columnheader")).toHaveLength(3);
    fireEvent.click(screen.getByTestId("mapping-openmetadata"));
    expect(screen.getByRole("table", { name: "Mapping to OpenMetadata" })).toBeTruthy();
    expect(screen.getByTestId("mapping-openmetadata").getAttribute("aria-checked")).toBe("true");
  });
});
