import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: { tab: "rights" } as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/design",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/design";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
const setPhone = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setPhone(false); });

describe("night round B26: decision rights read first on a phone", () => {
  it("each right shows who decides, who it escalates to and the threshold, with no inputs", () => {
    setPhone(true); show();
    const rows = screen.getAllByTestId("right-phone-row");
    expect(rows.length).toBe(useGov.getState().model.decisionRights.length);
    expect(rows[0]!.textContent).toMatch(/Decides.*Escalates to.*Threshold/);
    expect(within(rows[0]!).queryByRole("textbox")).toBeNull();
  });
  it("Edit opens that right's editor in place", () => {
    setPhone(true); show();
    const row = screen.getAllByTestId("right-phone-row")[0]!;
    fireEvent.click(within(row).getByRole("button", { name: /^Edit / }));
    expect(within(row).getByTestId("right-phone-editor")).toBeTruthy();
    expect(within(row).getAllByRole("textbox").length).toBe(2);
  });
  it("delete buttons are named, and larger screens keep the editable table", () => {
    setPhone(false); show();
    expect(screen.queryByTestId("rights-phone-list")).toBeNull();
    const first = useGov.getState().model.decisionRights[0]!;
    expect(screen.getByRole("button", { name: `Delete ${first.decision}` })).toBeTruthy();
  });
});
