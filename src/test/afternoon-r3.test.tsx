import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applySheet, previewSheet, SAMPLES } from "@/domain/engine/sheet-import";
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

import { Route as RegistersRoute } from "@/routes/registers";
import { Route as CatalogRoute } from "@/routes/catalog";
import { Route as ConfigureRoute } from "@/routes/configure";
import { Route as ImportRoute } from "@/routes/import";

const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };

beforeEach(() => {
  page.search = {}; page.navigate.mockReset();
  localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

describe("filled import samples", () => {
  it("import cleanly into a new model with every owner matched, and the terms link to the elements", () => {
    const m = createBlankModel();
    const c = previewSheet(m, "cdes", SAMPLES.cdes, "Sales");
    expect(c.items.length).toBe(8); expect(c.skipped).toEqual([]); expect(c.warnings).toEqual([]); expect(c.newRoles).toEqual([]);
    applySheet(m, c);
    const t = previewSheet(m, "terms", SAMPLES.terms, "Sales");
    expect(t.items.length).toBe(6); expect(t.skipped).toEqual([]); expect(t.warnings).toEqual([]); expect(t.newRoles).toEqual([]);
    applySheet(m, t);
    expect(m.terms.every((x) => x.cdeIds.length > 0)).toBe(true);
    expect(m.terms.find((x) => x.name === "Material")!.definition).toContain("raw material, part");
  });
  it("the import page can fill the box with the sample and offer a download", async () => {
    show(ImportRoute);
    expect(screen.getByTestId("import-sample-download")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("import-sample-try"));
    await waitFor(() => expect((screen.getByTestId("import-text") as HTMLTextAreaElement).value).toBe(SAMPLES.terms));
  });
});

describe("search on the registers", () => {
  it("filters a register by name and shows the count", async () => {
    page.search = { tab: "master" };
    const m = useGov.getState().model;
    // make the list long enough for the box to show
    useGov.getState().edit((x) => { const base = x.masterEntities![0]!; for (let i = 0; i < 8; i++) x.masterEntities!.push({ ...base, id: `me-x${i}`, name: `Extra entity ${i}` }); });
    show(RegistersRoute);
    const box = screen.getByLabelText("Search master entities");
    fireEvent.change(box, { target: { value: "Extra entity 3" } });
    await waitFor(() => expect(screen.getByTestId("list-count").textContent).toMatch(/^1 of \d+$/));
    fireEvent.change(box, { target: { value: "zzqxj" } });
    expect(await screen.findByTestId("list-no-match")).toBeInTheDocument();
    expect(m.masterEntities!.length).toBeGreaterThan(0);
  });
  it("starts filtered from ?q= even on a short list", () => {
    const name = useGov.getState().model.reports![0]!.name;
    page.search = { tab: "reports", q: name };
    show(RegistersRoute);
    expect((screen.getByLabelText("Search reports") as HTMLInputElement).value).toBe(name);
  });
  it("pages long registers 20 at a time", () => {
    useGov.getState().edit((x) => { const base = x.documents![0]!; for (let i = 0; i < 45; i++) x.documents!.push({ ...base, id: `d-x${i}`, title: `Extra doc ${i}` }); });
    page.search = { tab: "documents" };
    show(RegistersRoute);
    expect(screen.getByText(/Showing 20 of \d+ documents/)).toBeInTheDocument();
  });
});

describe("lineage picker search", () => {
  it("appears for a long list, narrows the picker and keeps the count", async () => {
    useGov.getState().edit((x) => { const base = x.cdes[0]!; for (let i = 0; i < 20; i++) x.cdes.push({ ...base, id: `cde-x${i}`, name: `Extra element ${i}` }); });
    page.search = { tab: "lineage" };
    show(CatalogRoute);
    fireEvent.change(screen.getByLabelText("Find a data element"), { target: { value: "Extra element 19" } });
    await waitFor(() => expect(screen.getByTestId("lineage-count").textContent).toMatch(/^1 of \d+$/));
  });
});

describe("search on quality rules", () => {
  it("starts from ?q= and says when nothing matches", async () => {
    const r = useGov.getState().model.dqRules.find((x) => x.kind !== "technical")!;
    page.search = { tab: "rules", q: r.name };
    show(ConfigureRoute);
    expect((screen.getByLabelText("Search rules") as HTMLInputElement).value).toBe(r.name);
    fireEvent.change(screen.getByLabelText("Search rules"), { target: { value: "zzqxj" } });
    expect(await screen.findByTestId("rules-no-match")).toBeInTheDocument();
  });
  it("a technical-only name opens the technical list", async () => {
    const t = useGov.getState().model.dqRules.find((x) => x.kind === "technical")!;
    page.search = { tab: "rules", q: t.name };
    show(ConfigureRoute);
    await waitFor(() => expect(screen.getByRole("button", { name: /Technical rules/ }).getAttribute("aria-pressed")).toBe("true"));
  });
});

describe("Quick search covers the registers and quality rules", () => {
  const m = createSeed();
  const find = (label: string, q: string) => searchModel(m, q).find((g) => g.label === label)?.hits[0];
  it("finds each register by name and opens that register filtered", () => {
    const cases: [string, string, string][] = [
      ["Master data", m.masterEntities![0]!.name, "master"],
      ["Code lists", m.codeLists![0]!.name, "reference"],
      ["Processing records", m.processingActivities![0]!.name, "processing"],
      ["Retention rules", m.retentionRules![0]!.recordClass, "retention"],
      ["Certified reports", m.reports![0]!.name, "reports"],
      ["Documents", m.documents![0]!.title, "documents"],
    ];
    for (const [label, q, tab] of cases) {
      const h = find(label, q);
      expect(h, label).toBeTruthy();
      expect(h!.to).toBe("/registers"); expect(h!.search).toEqual({ tab, q });
    }
  });
  it("finds a quality rule and opens the rules tab filtered", () => {
    const r = m.dqRules[0]!;
    expect(find("Data quality rules", r.name)).toMatchObject({ to: "/configure", search: { tab: "rules", q: r.name } });
  });
});
