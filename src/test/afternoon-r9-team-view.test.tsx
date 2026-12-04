import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { teamView, teamViewCsv } from "@/domain/engine/team-view";
import { roleReferences } from "@/domain/engine/roles";
import { createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";
import { download } from "@/lib/gov-utils";

vi.mock("@/lib/gov-utils", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/gov-utils")>()), download: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to, search }: { children: ReactNode; to: string; search?: Record<string, string> }) => <a href={to} data-search={JSON.stringify(search ?? {})}>{children}</a>,
}));
// jsdom's File has no text() in some versions
Object.defineProperty(File.prototype, "text", { configurable: true, value: function (this: File) { return new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(this); }); } });
import { Route as DesignRoute } from "@/routes/design";

beforeEach(() => {
  page.search = { tab: "model" }; localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
  vi.mocked(download).mockReset();
});
afterEach(cleanup);


describe("who answers for what", () => {
  it("counts each role's items by type and agrees with roleReferences", () => {
    const m = createSeed();
    const v = teamView(m);
    expect(v.rows.length).toBeGreaterThan(0);
    for (const r of v.rows) {
      expect(r.total).toBe(roleReferences(m, r.roleId).length);
      expect(Object.values(r.counts).reduce((a, b) => a + b, 0)).toBe(r.total);
    }
    expect(v.rows.map((r) => r.total)).toEqual([...v.rows.map((r) => r.total)].sort((a, b) => b - a));
  });
  it("lists items with no owner, including a dangling owner, and links them", () => {
    const m = createSeed();
    m.controls[0]!.ownerRoleId = "";
    m.cdes[0]!.ownerRoleId = "r-deleted";
    m.terms![0]!.ownerRoleId = null;
    const v = teamView(m);
    const kinds = v.unowned.map((u) => u.kind);
    expect(kinds).toContain("Control");
    expect(kinds).toContain("Critical data element");
    expect(kinds).toContain("Glossary term");
    expect(v.unowned.find((u) => u.kind === "Control")!.to).toBe("/configure");
    const none = createSeed();
    none.controls.forEach((c) => { c.ownerRoleId = m.roles[0]!.id; });
    expect(teamView(none).unowned.some((u) => u.kind === "Control")).toBe(false);
  });
  it("a closed quality issue and a contract with status none are not counted as unowned", () => {
    const m = createSeed();
    m.dqIssues.forEach((i) => { i.ownerRoleId = null; i.stage = "Closed"; });
    m.flows.forEach((f) => { delete f.contract; });
    const k = teamView(m).unowned.map((u) => u.kind);
    expect(k).not.toContain("Quality issue");
    expect(k).not.toContain("Data contract");
  });
  it("the CSV has the matrix, a no-owner line and the item list, BOM and CRLF", () => {
    const m = createSeed(); m.controls[0]!.ownerRoleId = "";
    const v = teamView(m);
    const csv = teamViewCsv(v);
    expect(csv.startsWith("\uFEFFRole,Person,")).toBe(true);
    expect(csv).toContain("\r\nNo owner,");
    expect(csv).toContain("Type,Item with no owner");
    expect(csv).toContain(`Control,${m.controls[0]!.name.includes(",") ? '"' : ""}${m.controls[0]!.name.split(",")[0]}`);
  });
  it("shows on the Operating model tab and downloads", () => {
    const m = createSeed(); m.controls[0]!.ownerRoleId = "";
    useGov.setState({ model: m });
    const C = DesignRoute.options.component as () => ReactNode;
    render(<C />);
    expect(screen.getByTestId("team-view")).toBeTruthy();
    expect(screen.getAllByTestId("team-view-row").length).toBeGreaterThan(0);
    expect(screen.getByTestId("team-view-unowned").textContent).toContain(m.controls[0]!.name);
    fireEvent.click(screen.getByTestId("team-view-csv"));
    expect(download).toHaveBeenCalledTimes(1);
    expect(vi.mocked(download).mock.calls[0]![0]).toBe("who-answers-for-what.csv");
  });
  it("an empty model shows a plain sentence and a disabled download", () => {
    const m = createSeed();
    m.roles = []; m.controls = []; m.cdes = []; m.terms = []; m.systems = []; m.decisionRights = []; m.aiDatasets = []; m.aiRules = [];
    m.ethicsReviews = []; m.commsPlan = []; m.dqIssues = []; m.masterEntities = []; m.codeLists = []; m.processingActivities = []; m.retentionRules = []; m.reports = []; m.flows = []; m.workflows = [];
    useGov.setState({ model: m });
    const C = DesignRoute.options.component as () => ReactNode;
    render(<C />);
    expect(screen.getByTestId("team-view").textContent).toMatch(/Nothing is owned yet/);
    expect((screen.getByTestId("team-view-csv") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("who answers for what: cells open the list, print", () => {
  it("clicking a number lists that role's items of that type, with links; clicking again closes", () => {
    const m = createSeed(); m.controls[0]!.ownerRoleId = "";
    useGov.setState({ model: m });
    const C = DesignRoute.options.component as () => ReactNode;
    render(<C />);
    const v = teamView(m);
    const row = v.rows.find((r) => (r.counts["Glossary term"] ?? 0) > 0)!;
    const cell = screen.getByTestId(`team-cell-${row.roleId}-Glossary term`);
    expect(screen.queryByTestId("team-view-detail")).toBeNull();
    fireEvent.click(cell);
    const detail = screen.getByTestId("team-view-detail");
    expect(detail.querySelectorAll("li").length).toBe(row.counts["Glossary term"]);
    expect(detail.querySelector("a")!.getAttribute("href")).toBe("/catalog");
    expect(cell.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(cell);
    expect(screen.queryByTestId("team-view-detail")).toBeNull();
    // the row total shows everything with its type
    fireEvent.click(screen.getByTestId(`team-cell-${row.roleId}-all`));
    expect(screen.getByTestId("team-view-detail").querySelectorAll("li").length).toBe(row.total);
    // the no-owner cells list what nobody owns
    fireEvent.click(screen.getByTestId("team-cell-none-Control"));
    expect(screen.getByTestId("team-view-detail").textContent).toContain(m.controls[0]!.name);
  });
  it("a zero cell is not clickable", () => {
    const m = createSeed();
    useGov.setState({ model: m });
    const C = DesignRoute.options.component as () => ReactNode;
    render(<C />);
    const v = teamView(m);
    const r = v.rows[0]!;
    const zero = v.kinds.find((k) => !(r.counts[k] ?? 0))!;
    expect(screen.queryByTestId(`team-cell-${r.roleId}-${zero}`)).toBeNull();
  });
  it("Print marks the page for the card's print rules and removes the mark afterwards", () => {
    const spy = vi.spyOn(window, "print").mockImplementation(() => {});
    useGov.setState({ model: createSeed() });
    const C = DesignRoute.options.component as () => ReactNode;
    render(<C />);
    fireEvent.click(screen.getByTestId("team-view-print"));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains("print-team")).toBe(true);
    expect(document.querySelectorAll("[data-print-skip]").length).toBeGreaterThan(0);
    expect(document.getElementById("who-answers")!.closest("[data-print-skip]")).toBeNull();
    window.dispatchEvent(new Event("afterprint"));
    expect(document.body.classList.contains("print-team")).toBe(false);
    expect(document.querySelectorAll("[data-print-skip]").length).toBe(0);
    spy.mockRestore();
  });
});
