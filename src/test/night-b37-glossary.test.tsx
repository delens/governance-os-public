import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  useRouterState: () => "/glossary",
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route } from "@/routes/glossary";

const show = () => { const C = Route.options.component as () => ReactNode; return render(<C />); };
afterEach(cleanup);

describe("night round B37: the letter bar stays in reach", () => {
  it("sticks under the header, scrolls sideways on a phone and every letter has a target", () => {
    show();
    const nav = screen.getByTestId("glossary-letters");
    expect(nav.className).toMatch(/sticky top-12/);
    expect(nav.className).toContain("overflow-x-auto");
    expect(nav.className).not.toMatch(/-mx-/);
    for (const a of nav.querySelectorAll("a")) expect(document.getElementById(a.getAttribute("href")!.slice(1))).not.toBeNull();
  });
  it("jump targets leave room for the header and the bar", () => {
    show();
    for (const e of screen.getAllByTestId("glossary-entry")) expect(e.className).toContain("scroll-mt-32");
  });
});
