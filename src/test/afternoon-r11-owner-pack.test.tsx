import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { matchResponsible, responsibleOptions, urlOwner } from "@/lib/list-facets";
import { ownerListLink, teamView } from "@/domain/engine/team-view";
import { searchModel } from "@/domain/engine/search";
import { modelFileText } from "@/domain/engine/model-file";
import { createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to, search, "data-testid": tid }: { children: ReactNode; to: string; search?: Record<string, string>; "data-testid"?: string }) => <a href={to} data-testid={tid} data-search={JSON.stringify(search ?? {})}>{children}</a>,
}));
Object.defineProperty(File.prototype, "text", { configurable: true, value: function (this: File) { return new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(this); }); } });
import { Route as CatalogRoute } from "@/routes/catalog";
import { Route as DesignRoute } from "@/routes/design";
import { Route as RegistersRoute } from "@/routes/registers";
import { Route as PackRoute } from "@/routes/pack";

const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };
beforeEach(() => {
  page.search = {}; localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("owner facet helpers", () => {
  it("matches owner or steward, none and all", () => {
    expect(matchResponsible("a", "b", "all")).toBe(true);
    expect(matchResponsible(null, "b", "none")).toBe(true);
    expect(matchResponsible("a", "b", "none")).toBe(false);
    expect(matchResponsible("a", "b", "b")).toBe(true);
    expect(matchResponsible("a", "b", "c")).toBe(false);
  });
  it("options list used roles and keeps a role named in the address", () => {
    const roles = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
    expect(responsibleOptions([{ ownerRoleId: "a", stewardRoleId: "b" }], roles, "all").map((o) => o.id)).toEqual(["all", "none", "a", "b"]);
    expect(responsibleOptions([], roles, "c").map((o) => o.id)).toEqual(["all", "none", "c"]);
  });
  it("reads ?owner= as a short string only", () => {
    expect(urlOwner({ owner: "none" })).toEqual({ owner: "none" });
    expect(urlOwner({ owner: 5 })).toEqual({});
    expect(urlOwner({ owner: "x".repeat(200) }).owner!.length).toBe(60);
  });
  it("owner list links exist for the types whose page has the filter", () => {
    expect(ownerListLink("Glossary term", "r1")).toEqual({ to: "/catalog", search: { tab: "glossary", owner: "r1" } });
    expect(ownerListLink("Critical data element", "none")).toEqual({ to: "/design", search: { tab: "model", owner: "none" } });
    expect(ownerListLink("Report", "r1")!.search.tab).toBe("reports");
    expect(ownerListLink("Control", "r1")).toBeNull();
  });
});

describe("owner filter on the lists", () => {
  it("Glossary: the dropdown narrows by owner or steward and ?owner= preselects it", () => {
    const m = createSeed();
    useGov.setState({ model: m });
    const id = m.terms.find((t) => t.ownerRoleId)!.ownerRoleId!;
    const expected = m.terms.filter((t) => t.ownerRoleId === id || t.stewardRoleId === id).length;
    page.search = { tab: "glossary", owner: id };
    const { container } = show(CatalogRoute);
    expect(container.querySelectorAll("tbody tr").length).toBe(expected);
    expect(screen.getByTestId("filter-owner").textContent).toBe(m.roles.find((r) => r.id === id)!.name);
  });
  it("Glossary: ?owner=none shows terms with no owner; an unknown role shows nothing, with the way out", () => {
    const m = createSeed();
    m.terms[0]!.ownerRoleId = null;
    useGov.setState({ model: m });
    page.search = { tab: "glossary", owner: "none" };
    const { container, unmount } = show(CatalogRoute);
    expect(container.querySelectorAll("tbody tr").length).toBe(m.terms.filter((t) => !t.ownerRoleId).length);
    unmount();
    page.search = { tab: "glossary", owner: "r-nobody" };
    const again = show(CatalogRoute);
    expect(again.container.querySelectorAll("tbody tr").length).toBe(0);
    expect(again.container.textContent).toMatch(/No terms match/);
  });
  it("Data elements: ?owner= filters the ownership list and the dropdown shows the role", () => {
    const m = createSeed();
    useGov.setState({ model: m });
    const id = m.cdes.find((c) => c.ownerRoleId)!.ownerRoleId!;
    const expected = m.cdes.filter((c) => c.ownerRoleId === id || c.stewardRoleId === id).length;
    page.search = { tab: "model", owner: id };
    show(DesignRoute);
    const card = document.getElementById("cde-ownership")!;
    expect(card.querySelectorAll("tbody tr").length).toBe(expected);
    expect(card.textContent).toContain(`(${expected} of ${m.cdes.length})`);
  });
  it("Registers: ?owner= preselects the owner filter", () => {
    const m = createSeed();
    useGov.setState({ model: m });
    const id = m.reports!.find((r) => r.ownerRoleId)!.ownerRoleId!;
    page.search = { tab: "reports", owner: id };
    show(RegistersRoute);
    expect(screen.getByTestId("filter-owner").textContent).toBe(m.roles.find((r) => r.id === id)!.name);
  });
  it("the matrix detail offers the filtered list", () => {
    const m = createSeed();
    useGov.setState({ model: m });
    page.search = { tab: "model" };
    show(DesignRoute);
    const v = teamView(m);
    const row = v.rows.find((r) => (r.counts["Glossary term"] ?? 0) > 0)!;
    fireEvent.click(screen.getByTestId(`team-cell-${row.roleId}-Glossary term`));
    const a = screen.getByTestId("team-view-open-list");
    expect(a.getAttribute("href")).toBe("/catalog");
    expect(JSON.parse(a.getAttribute("data-search")!)).toEqual({ tab: "glossary", owner: row.roleId });
  });
});

describe("committee pack", () => {
  it("has health, the last closed period, findings and who answers for what; no file comparison without a file", () => {
    useGov.setState({ model: createSeed() });
    show(PackRoute);
    expect(screen.getByTestId("pack-section-1").textContent).toMatch(/Health summary/);
    expect(screen.getByTestId("pack-section-2").textContent).toMatch(/Critical reports and regulatory risk/);
    expect(screen.getByTestId("pack-section-3").textContent).toMatch(/What changed since/);
    expect(screen.getByTestId("pack-section-4").textContent).toMatch(/Top findings/);
    expect(screen.getByTestId("pack-section-5").textContent).toMatch(/Gaps in ownership/);
    expect(screen.getByTestId("pack-appendix").textContent).toMatch(/Appendix: who answers for what/);
    expect(screen.queryByTestId("pack-changed")).toBeNull();
    expect(screen.getAllByTestId("pack-matrix-row").length).toBe(teamView(createSeed()).rows.length);
    expect(screen.getByTestId("pack-findings").querySelectorAll("tbody tr").length).toBeGreaterThan(0);
  });
  it("adds 'what changed' once a saved file is chosen, and numbers the sections again", async () => {
    const saved = createSeed();
    saved.terms = saved.terms.slice(1);
    useGov.setState({ model: createSeed() });
    show(PackRoute);
    const file = new File([modelFileText(saved)], "saved.json", { type: "application/json" });
    fireEvent.change(screen.getByTestId("pack-file"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByTestId("pack-changed")).toBeTruthy());
    // One comparison only (review C B5): the chosen file replaces the last-period section and the page-one summary.
    expect(screen.getByTestId("pack-section-4").textContent).toMatch(/What changed since saved\.json/);
    expect(screen.getByTestId("pack-section-5").textContent).toMatch(/Gaps in ownership/);
    expect((screen.getByTestId("pack").textContent ?? "").match(/What changed/g)?.length).toBe(1);
    expect(screen.queryByTestId("pack-since")).toBeNull();
    expect(screen.getByTestId("pack-changed").textContent).toMatch(/1 added/);
  });
  it("a file that is not a model shows a message and no section", async () => {
    useGov.setState({ model: createSeed() });
    show(PackRoute);
    fireEvent.change(screen.getByTestId("pack-file"), { target: { files: [new File(["not json"], "x.json")] } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.queryByTestId("pack-changed")).toBeNull();
  });
  it("Print calls the browser print and Quick search finds the page", () => {
    const spy = vi.spyOn(window, "print").mockImplementation(() => {});
    useGov.setState({ model: createSeed() });
    show(PackRoute);
    fireEvent.click(screen.getByTestId("pack-print"));
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    expect(searchModel(createSeed(), "committee pack").flatMap((g) => g.hits).some((h) => h.to === "/pack")).toBe(true);
  });
});
