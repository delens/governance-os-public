import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  useRouterState: () => "/about",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as AboutRoute } from "@/routes/about";

const show = () => { const C = AboutRoute.options.component as () => ReactNode; return render(<C />); };
afterEach(cleanup);

describe("night round B20: About reads quickly on a phone", () => {
  it("regulation notes clamp to two lines on a phone and open with Read more", () => {
    show();
    const item = screen.getAllByTestId(/^about-ref-/)[0]!;
    const p = item.querySelector("p")!;
    expect(p.className).toContain("line-clamp-2");
    expect(p.className).toContain("sm:line-clamp-none");
    const btn = within(item).getByRole("button", { name: "Read more" });
    expect(btn.className).toContain("sm:hidden");
    fireEvent.click(btn);
    expect(p.className).not.toContain(" line-clamp-2");
    expect(within(item).getByRole("button", { name: "Show less" }).getAttribute("aria-expanded")).toBe("true");
  });
  it("what it does is a divided list on a phone and cards from sm up", () => {
    show();
    const ul = screen.getByTestId("about-does");
    expect(ul.className).toContain("divide-y");
    expect(ul.querySelector("li")!.className).toContain("sm:rounded-lg");
  });
  it("still names Patrick Lens with no employer", () => {
    show();
    expect(screen.getByTestId("about-who").textContent).toMatch(/Patrick Lens\.$/);
  });
});
