import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";
import { matchesQuery, searchModel } from "@/domain/engine/search";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

import { Route as DesignRoute } from "@/routes/design";
import { Route as DqRoute } from "@/routes/dq-issues";
import { Route as AiRoute } from "@/routes/ai-rules";

const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };

beforeEach(() => {
  page.search = {}; page.navigate.mockReset();
  localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("matchesQuery", () => {
  it("needs every word, ignores case and accents, and an empty query matches", () => {
    expect(matchesQuery("", "anything")).toBe(true);
    expect(matchesQuery("  ", null)).toBe(true);
    expect(matchesQuery("net rev", "Net Revenue")).toBe(true);
    expect(matchesQuery("NET zzz", "Net Revenue")).toBe(false);
    expect(matchesQuery("cafe", "Café")).toBe(true);
  });
});

describe("Quick search deep links", () => {
  const m = createSeed();
  const first = (label: string, q: string) => searchModel(m, q).find((g) => g.label === label)!.hits[0]!;
  it("a data element opens the ownership table filtered to it", () => {
    const c = m.cdes[0]!;
    const h = first("Critical data elements", c.name);
    expect(h.to).toBe("/design"); expect(h.search).toEqual({ tab: "model", q: c.name });
  });
  it("a role and a process open the filtered Roles and RACI lists", () => {
    const r = m.roles[0]!; const p = m.processes[0]!;
    expect(first("Roles and people", r.name).search).toEqual({ tab: "roles", q: r.name });
    expect(first("Governance processes", p.name).search).toEqual({ tab: "raci", q: p.name });
  });
  it("an issue and an AI rule open that record", () => {
    const i = m.dqIssues[0]!; const a = m.aiRules[0]!;
    expect(first("Data quality issues", i.title)).toMatchObject({ to: "/dq-issues", search: { issue: i.id } });
    expect(first("AI data rules", a.source)).toMatchObject({ to: "/ai-rules", search: { rule: a.id } });
  });
});

describe("Design search boxes", () => {
  it("filters the data element table, counts the matches and clears", async () => {
    page.search = { tab: "model" };
    show(DesignRoute);
    const m = useGov.getState().model;
    expect(m.cdes.length).toBeGreaterThan(6);
    const box = screen.getByLabelText("Search data elements");
    const target = m.cdes[2]!;
    fireEvent.change(box, { target: { value: target.name } });
    await waitFor(() => expect(screen.getByText(new RegExp(`\\(\\d+ of ${m.cdes.length}\\)`))).toBeInTheDocument());
    expect(screen.getAllByText(target.name).length).toBeGreaterThan(0);
    fireEvent.change(box, { target: { value: "zzqxj" } });
    expect(await screen.findByTestId("cde-no-match")).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("cde-no-match")).getByText("Clear the search"));
    await waitFor(() => expect((box as HTMLInputElement).value).toBe(""));
  });
  it("starts filtered when the address carries ?q= and scrolls to the table", async () => {
    const c = useGov.getState().model.cdes[0]!;
    page.search = { tab: "model", q: c.name };
    show(DesignRoute);
    expect((screen.getByLabelText("Search data elements") as HTMLInputElement).value).toBe(c.name);
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });
  it("the without-an-owner switch keeps only unowned elements", async () => {
    useGov.getState().edit((m) => { m.cdes[0]!.ownerRoleId = null; });
    page.search = { tab: "model" };
    show(DesignRoute);
    fireEvent.click(screen.getByLabelText(/Without an owner/));
    await waitFor(() => expect(screen.getByText(/\(\d+ of \d+\)/)).toBeInTheDocument());
  });
  it("filters the roles list from ?q=", () => {
    const r = useGov.getState().model.roles[0]!;
    page.search = { tab: "roles", q: r.name };
    show(DesignRoute);
    expect((screen.getByLabelText("Search roles") as HTMLInputElement).value).toBe(r.name);
  });
});

describe("opening the exact record", () => {
  it("?issue=ID opens that issue", async () => {
    const i = useGov.getState().model.dqIssues[0]!;
    page.search = { issue: i.id };
    show(DqRoute);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getAllByText(i.title).length).toBeGreaterThan(0);
  });
  it("?rule=ID opens that AI rule's editor", async () => {
    const a = useGov.getState().model.aiRules[0]!;
    page.search = { rule: a.id };
    show(AiRoute);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("lazy Quick search", () => {
  it("the shell only imports the dialog on first use", () => {
    const s = readFileSync("src/components/gov/QuickSearch.tsx", "utf8");
    expect(s).toContain('lazy(() => import("./QuickSearchDialog"))');
    expect(s).not.toContain("ui/command");
    expect(s).not.toContain("engine/search");
  });
});
