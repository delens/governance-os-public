import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CSV_BOM, csvFileName, exportCdesCsv, exportContractsCsv, exportDocumentsCsv, exportMasterCsv, exportTermsCsv, toCsv } from "@/domain/engine/sheet-export";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { matchOwner, matchStatus, ownerFacetOptions } from "@/lib/list-facets";
import { createBlankModel, createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";
import { download } from "@/lib/gov-utils";

vi.mock("@/lib/gov-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/gov-utils")>();
  return { ...actual, download: vi.fn() };
});

const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

import { Route as RegistersRoute } from "@/routes/registers";
import { Route as CatalogRoute } from "@/routes/catalog";
import { Route as DesignRoute } from "@/routes/design";

const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };

beforeEach(() => {
  page.search = {}; page.navigate.mockReset();
  localStorage.clear(); useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
  vi.mocked(download).mockReset();
});
afterEach(cleanup);

const strip = (csv: string) => csv.replace(/^\uFEFF/, "");
const rows = (csv: string) => strip(csv).trimEnd().split("\r\n");

describe("CSV export", () => {
  it("is Excel-friendly: BOM, CRLF, quoted commas, and a leading = is made safe", () => {
    const csv = toCsv(["Name", "Note"], [["Active, customer", "=1+1"]]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv).toContain("\r\n");
    expect(csv).toContain('"Active, customer"');
    expect(csv).toContain("'=1+1");
  });

  it("glossary and data elements round-trip through import into a new model", () => {
    const src = createSeed();
    const cdesCsv = exportCdesCsv(src);
    const termsCsv = exportTermsCsv(src);
    expect(rows(cdesCsv)[0]).toBe("Name,Domain,Owner,Steward,Certified,Reports");
    expect(rows(termsCsv)[0]).toBe("Name,Definition,Domain,Owner,Steward,Status,Synonyms,Classification,Review due,Data elements");
    expect(rows(cdesCsv).length - 1).toBe(src.cdes.length);
    expect(rows(termsCsv).length - 1).toBe(src.terms.length);

    const dest = createBlankModel();
    dest.roles = structuredClone(src.roles);
    const cPreview = previewSheet(dest, "cdes", cdesCsv, "Sales");
    expect(cPreview.skipped).toEqual([]);
    expect(cPreview.items.length).toBe(src.cdes.length);
    applySheet(dest, cPreview);
    const tPreview = previewSheet(dest, "terms", termsCsv, "Sales");
    expect(tPreview.skipped).toEqual([]);
    expect(tPreview.items.length).toBe(src.terms.length);
    applySheet(dest, tPreview);

    const byName = <T extends { name: string }>(xs: T[]) => new Map(xs.map((x) => [x.name.toLowerCase(), x]));
    const destC = byName(dest.cdes);
    for (const c of src.cdes) {
      const d = destC.get(c.name.toLowerCase())!;
      expect(d.domain).toBe(c.domain);
      expect(d.certified).toBe(c.certified);
      expect(d.regulatoryReports).toEqual(c.regulatoryReports);
      expect(dest.roles.find((r) => r.id === d.ownerRoleId)?.name).toBe(src.roles.find((r) => r.id === c.ownerRoleId)?.name);
    }
    const destT = byName(dest.terms);
    for (const t of src.terms) {
      const d = destT.get(t.name.toLowerCase())!;
      expect(d.definition).toBe(t.definition);
      expect(d.status).toBe(t.status);
      expect(d.classification).toBe(t.classification);
      expect(d.synonyms).toEqual(t.synonyms);
      expect(d.reviewDue).toBe(t.reviewDue);
      const srcEls = t.cdeIds.map((id) => src.cdes.find((c) => c.id === id)!.name).sort();
      const destEls = d.cdeIds.map((id) => dest.cdes.find((c) => c.id === id)!.name).sort();
      expect(destEls).toEqual(srcEls);
    }
  });

  it("exports each register with one data row per record and the owner's role name", () => {
    const m = createSeed();
    const master = rows(exportMasterCsv(m));
    expect(master[0]!.startsWith("Name,Domain,Owner")).toBe(true);
    expect(master.length - 1).toBe(m.masterEntities!.length);
    const owner = m.roles.find((r) => r.id === m.masterEntities![0]!.ownerRoleId)?.name;
    if (owner) expect(master.some((l) => l.includes(owner))).toBe(true);
    expect(rows(exportDocumentsCsv(m)).length - 1).toBe(m.documents!.length);
    expect(rows(exportContractsCsv(m)).length - 1).toBe(m.flows.length);
    expect(csvFileName(m, "glossary")).toMatch(/halvard-group-glossary\.csv/);
  });
});

describe("owner and status facets", () => {
  it("matchOwner and matchStatus keep the right rows", () => {
    expect(matchOwner(null, "all")).toBe(true);
    expect(matchOwner(null, "none")).toBe(true);
    expect(matchOwner("r1", "none")).toBe(false);
    expect(matchOwner("r1", "r1")).toBe(true);
    expect(matchStatus("in-review", "all")).toBe(true);
    expect(matchStatus("in-review", "in-review")).toBe(true);
    expect(matchStatus("draft", "in-review")).toBe(false);
    const opts = ownerFacetOptions([null, "r1", "r1"], [{ id: "r1", name: "Sales owner" }, { id: "r2", name: "Unused" }]);
    expect(opts.map((o) => o.id)).toEqual(["all", "none", "r1"]);
  });

  it("the documents register has owner and status dropdowns and a spreadsheet button", async () => {
    page.search = { tab: "documents" };
    show(RegistersRoute);
    expect(screen.getByTestId("export-documents")).toBeInTheDocument();
    const trigger = screen.getByTestId("filter-status");
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("option", { name: "In review" }));
    await waitFor(() => expect(screen.getByTestId("list-count").textContent).toMatch(/ of /));
  });

  it("the glossary and data elements pages offer a spreadsheet download", () => {
    show(CatalogRoute);
    fireEvent.click(screen.getByTestId("export-glossary"));
    expect(vi.mocked(download)).toHaveBeenCalled();
    const [name, body, type] = vi.mocked(download).mock.calls[0]!;
    expect(name).toMatch(/glossary\.csv$/);
    expect(String(body).startsWith(CSV_BOM)).toBe(true);
    expect(type).toBe("text/csv;charset=utf-8");

    page.search = { tab: "model" };
    show(DesignRoute);
    fireEvent.click(screen.getByTestId("export-data-elements"));
    expect(vi.mocked(download).mock.calls.at(-1)?.[0]).toMatch(/data-elements\.csv$/);
  });
});
