import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compareModels, diffCsv } from "@/domain/engine/compare";
import { modelFileText } from "@/domain/engine/model-file";
import { searchModel } from "@/domain/engine/search";
import { createBlankModel, createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { Route as ExportRoute } from "@/routes/export";
import { Route as ConfigureRoute } from "@/routes/configure";
import { Route as RegistersRoute } from "@/routes/registers";
const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };
const fileOf = (text: string) => new File([text], "old-model.json", { type: "application/json" });
// jsdom's File has no text() in some versions
Object.defineProperty(File.prototype, "text", { configurable: true, value: function (this: File) { return new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(this); }); } });

beforeEach(() => {
  page.search = {}; page.navigate.mockReset(); localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("compareModels", () => {
  it("is empty for the same model", () => {
    const m = createSeed();
    const d = compareModels(m, structuredClone(m));
    expect(d.total).toBe(0); expect(d.groups).toEqual([]);
    expect(d.before.health).toBe(d.now.health);
  });
  it("reports added, removed, changed and renamed records, matched by id", () => {
    const before = createSeed();
    const now = structuredClone(before);
    const t0 = now.terms[0]!; const oldName = t0.name;
    t0.name = "Renamed term"; t0.status = t0.status === "Approved" ? "Draft" : "Approved";
    const removed = now.terms.pop()!;
    now.terms.push({ ...now.terms[1]!, id: "t-new", name: "Brand new term" });
    now.cdes[0]!.certified = !now.cdes[0]!.certified;
    now.roles[0]!.holder = "Someone New";
    now.dqIssues[0]!.stage = "Closed";
    const d = compareModels(before, now);
    const terms = d.groups.find((g) => g.label === "Glossary terms")!;
    expect(terms.added).toEqual(["Brand new term"]);
    expect(terms.removed).toEqual([removed.name]);
    expect(terms.changed[0]!.name).toBe("Renamed term");
    expect(terms.changed[0]!.what.join(" ")).toContain(`renamed from “${oldName}”`);
    expect(terms.changed[0]!.what.join(" ")).toContain("status:");
    expect(d.groups.find((g) => g.label === "Critical data elements")!.changed[0]!.what[0]).toMatch(/^certified: (yes|no) → (yes|no)$/);
    expect(d.groups.find((g) => g.label === "Roles and people")!.changed[0]!.what[0]).toContain("→ Someone New");
    expect(d.groups.find((g) => g.label === "Data quality issues")!.changed[0]!.what.join()).toContain("→ Closed");
    expect(d.total).toBe(6);
  });
  it("names the owner role, not its id", () => {
    const before = createSeed(); const now = structuredClone(before);
    const c = now.cdes[0]!; const other = now.roles.find((r) => r.id !== c.ownerRoleId)!;
    c.ownerRoleId = other.id;
    const w = compareModels(before, now).groups[0]!.changed[0]!.what.join(" ");
    expect(w).toContain(`→ ${other.name}`);
    expect(w).not.toContain(other.id);
  });
  it("shows health as not scored for an empty own model and exports CSV with quoting", () => {
    const d = compareModels(createBlankModel(), createSeed());
    expect(d.before.health).toBeNull(); expect(d.now.health).not.toBeNull();
    const before = createSeed(); const now = structuredClone(before); now.terms[0]!.name = 'Say "hi", twice';
    const csv = diffCsv(compareModels(before, now));
    expect(csv.split("\n")[0]).toBe("Area,Change,Item,Detail");
    expect(csv).toContain('"Say ""hi"", twice"');
  });
});

describe("What changed card", () => {
  it("compares a saved file with the model in use and replaces nothing", async () => {
    const saved = modelFileText(useGov.getState().model);
    useGov.getState().edit((m) => { m.terms[0]!.status = m.terms[0]!.status === "Approved" ? "Draft" : "Approved"; });
    const versionBefore = useGov.getState().model.version;
    show(ExportRoute);
    fireEvent.change(screen.getByTestId("compare-file"), { target: { files: [fileOf(saved)] } });
    expect(await screen.findByTestId("compare-result")).toBeInTheDocument();
    expect(screen.getByTestId("compare-result").textContent).toMatch(/1 difference/);
    expect(screen.getAllByTestId("compare-group").length).toBe(1);
    expect(useGov.getState().model.version).toBe(versionBefore);
  });
  it("says so for an unreadable file", async () => {
    show(ExportRoute);
    fireEvent.change(screen.getByTestId("compare-file"), { target: { files: [fileOf("not json")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/not a Governance OS model file/);
  });
});

describe("Quick search: Controls & KPIs and data flows", () => {
  const m = createSeed();
  const first = (label: string, q: string) => searchModel(m, q).find((g) => g.label === label)?.hits[0];
  it("finds workflows, controls and KPIs and opens that tab filtered", () => {
    expect(first("Workflows", m.workflows[0]!.name)).toMatchObject({ to: "/configure", search: { tab: "workflows", q: m.workflows[0]!.name } });
    expect(first("Controls", m.controls[0]!.name)).toMatchObject({ to: "/configure", search: { tab: "controls", q: m.controls[0]!.name } });
    expect(first("KPIs", m.kpis[0]!.name)).toMatchObject({ to: "/configure", search: { tab: "kpis", q: m.kpis[0]!.name } });
  });
  it("finds a data flow by either system and opens the contracts filtered", () => {
    const f = m.flows[0]!; const from = m.systems.find((s) => s.id === f.from)!.name;
    const h = first("Data flows and contracts", from)!;
    expect(h.to).toBe("/registers"); expect(h.search!["tab"]).toBe("contracts");
  });
});

describe("filters on Controls, KPIs, workflows and contracts", () => {
  it("starts the controls table filtered from ?q= and says when nothing matches", async () => {
    const c = useGov.getState().model.controls[0]!;
    page.search = { tab: "controls", q: c.name };
    show(ConfigureRoute);
    expect((screen.getByLabelText("Search controls") as HTMLInputElement).value).toBe(c.name);
    fireEvent.change(screen.getByLabelText("Search controls"), { target: { value: "zzqxj" } });
    expect(await screen.findByTestId("list-no-match")).toBeInTheDocument();
  });
  it("filters KPIs from ?q=", () => {
    const k = useGov.getState().model.kpis[0]!;
    page.search = { tab: "kpis", q: k.name };
    show(ConfigureRoute);
    expect((screen.getByLabelText("Search measures") as HTMLInputElement).value).toBe(k.name);
  });
  it("selects the workflow named in ?q=", async () => {
    const w = useGov.getState().model.workflows[1]!;
    page.search = { tab: "workflows", q: w.name };
    show(ConfigureRoute);
    await waitFor(() => expect(screen.getAllByText(w.name).length).toBeGreaterThan(0));
  });
  it("filters the data contracts list from ?q=", () => {
    page.search = { tab: "contracts", q: "zzqxj" };
    show(RegistersRoute);
    expect(screen.getByTestId("list-no-match")).toBeInTheDocument();
  });
});
