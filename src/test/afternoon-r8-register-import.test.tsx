import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyRegister, previewRegister, REGISTER_KINDS, REGISTER_TEMPLATES } from "@/domain/engine/register-import";
import { exportCodeListsCsv, exportDocumentsCsv, exportMasterCsv, exportReportsCsv } from "@/domain/engine/sheet-export";
import { createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
const page = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => page.search, useNavigate: () => page.navigate }),
  useRouterState: () => "/",
  useNavigate: () => page.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
import { Route as ImportRoute } from "@/routes/import";

beforeEach(() => { page.search = {}; localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(cleanup);

const emptied = () => { const m = createSeed(); m.masterEntities = []; m.codeLists = []; m.reports = []; m.documents = []; return m; };
const strip = (f: unknown) => JSON.parse(JSON.stringify(f, (k, v) => (k === "id" ? undefined : v)));

describe("register import round-trips the exports", () => {
  it.each([
    ["master", exportMasterCsv, "masterEntities"],
    ["reference", exportCodeListsCsv, "codeLists"],
    ["reports", exportReportsCsv, "reports"],
    ["documents", exportDocumentsCsv, "documents"],
  ] as const)("%s", (kind, exporter, key) => {
    const src = createSeed();
    const original = (src[key] ?? []) as unknown[];
    expect(original.length).toBeGreaterThan(0);
    const dest = emptied();
    const p = previewRegister(dest, kind, exporter(src));
    expect(p.skipped).toEqual([]);
    expect(p.warnings).toEqual([]);
    expect(p.items.length).toBe(original.length);
    expect(applyRegister(dest, p)).toBe(original.length);
    // same field values (ids differ), with ids of roles, systems and data elements pointing at the same things
    expect(strip(dest[key])).toEqual(strip(original));
  });

  it("skips names already there and reports unknown owners and systems as notes", () => {
    const m = createSeed();
    const first = m.documents![0]!.title;
    const csv = `Title,Kind,Owner,Status\n${first},policy,,draft\nNew policy,policy,Nobody Such,approved\nBad kind,wizard,,\n`;
    const p = previewRegister(m, "documents", csv);
    expect(p.items.length).toBe(2);
    expect(p.skipped.map((s) => s.row)).toEqual([2]);
    expect(p.warnings.some((w) => /Nobody Such/.test(w.message))).toBe(true);
    expect(p.warnings.some((w) => /wizard/.test(w.message))).toBe(true);
    const before = m.documents!.length;
    applyRegister(m, p);
    expect(m.documents!.length).toBe(before + 2);
  });

  it("needs a name column and tolerates Excel's BOM and semicolons", () => {
    const m = createSeed();
    expect(previewRegister(m, "reports", "Foo,Bar\n1,2\n").skipped[0]!.reason).toMatch(/No name column/);
    const p = previewRegister(m, "reports", "\uFEFFName;Audience;Status\nQuarterly pack;board;in review\n");
    expect(p.items.length).toBe(1);
    expect(p.warnings).toEqual([]);
    expect((p.items[0] as unknown as { status: string }).status).toBe("in-review");
  });

  it("every template imports on its own as one row", () => {
    for (const k of REGISTER_KINDS) {
      const p = previewRegister(createBlankLike(), k.id, REGISTER_TEMPLATES[k.id]);
      expect(p.items.length).toBe(1);
    }
  });
});
const createBlankLike = () => emptied();

describe("the Registers card on the import page", () => {
  it("previews and adds rows, then links to the register", async () => {
    const C = ImportRoute.options.component as () => ReactNode;
    render(<C />);
    const before = useGov.getState().model.documents!.length;
    fireEvent.click(screen.getByTestId("regimport-kind-documents"));
    fireEvent.change(screen.getByTestId("regimport-text"), { target: { value: "Title,Kind,Status\nImport test policy,policy,draft\n" } });
    expect(await screen.findByTestId("regimport-summary")).toHaveTextContent("1 to add");
    fireEvent.click(screen.getByTestId("regimport-apply"));
    await waitFor(() => expect(screen.getByTestId("regimport-done")).toBeInTheDocument());
    expect(useGov.getState().model.documents!.length).toBe(before + 1);
  });
});
