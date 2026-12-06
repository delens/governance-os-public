import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyRegister, previewRegister, REGISTER_KINDS, registerTemplate } from "@/domain/engine/register-import";
import { exportCodeListsCsv, exportContractsCsv, exportDocumentsCsv, exportMasterCsv, exportProcessingCsv, exportReportsCsv, exportRetentionCsv } from "@/domain/engine/sheet-export";
import { groupNotes, groupSkipped, rowsLabel } from "@/domain/engine/import-notes";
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

const emptied = () => { const m = createSeed(); m.masterEntities = []; m.codeLists = []; m.reports = []; m.documents = []; m.processingActivities = []; m.retentionRules = []; return m; };
const strip = (f: unknown) => JSON.parse(JSON.stringify(f, (k, v) => (k === "id" ? undefined : v)));

describe("register import round-trips the exports", () => {
  it.each([
    ["master", exportMasterCsv, "masterEntities"],
    ["reference", exportCodeListsCsv, "codeLists"],
    ["reports", exportReportsCsv, "reports"],
    ["documents", exportDocumentsCsv, "documents"],
    ["processing", exportProcessingCsv, "processingActivities"],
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
      const base = createBlankLike();
      if (k.id === "contracts") { base.flows = createSeed().flows; base.systems = createSeed().systems; base.flows.forEach((f) => { delete f.contract; }); }
      const p = previewRegister(base, k.id, registerTemplate(base, k.id));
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

describe("round 9: processing, retention, contracts and grouped notes", () => {
  it("retention rows link to processing records by name when both are imported in order", () => {
    const src = createSeed();
    const dest = emptied();
    applyRegister(dest, previewRegister(dest, "processing", exportProcessingCsv(src)));
    const p = previewRegister(dest, "retention", exportRetentionCsv(src));
    expect(p.warnings).toEqual([]);
    applyRegister(dest, p);
    expect(dest.retentionRules!.map((r) => r.processingActivityIds.length)).toEqual(src.retentionRules!.map((r) => r.processingActivityIds.length));
  });

  it("data contracts set on existing flows round-trip; a second run finds them unchanged (review C B2)", () => {
    const src = createSeed();
    const withContract = src.flows.filter((f) => f.contract && f.contract.status !== "none");
    expect(withContract.length).toBeGreaterThan(0);
    const dest = createSeed();
    dest.flows.forEach((f) => { delete f.contract; });
    const p = previewRegister(dest, "contracts", exportContractsCsv(src));
    expect(p.warnings).toEqual([]);
    expect(p.items.length).toBe(withContract.length);
    expect(applyRegister(dest, p)).toBe(withContract.length);
    for (const f of withContract) {
      const d = dest.flows.find((x) => x.id === f.id)!;
      expect(strip(d.contract)).toEqual(strip(f.contract));
    }
    // a second run finds them all already done
    const again = previewRegister(dest, "contracts", exportContractsCsv(src));
    expect(again.items.length).toBe(0);
    expect(again.updates).toEqual([]);
    expect(again.skipped).toEqual([]);
    expect(again.unchanged).toBe(dest.flows.length);
  });

  it("a contract row for a flow that is not in the model is skipped with a reason", () => {
    const m = createSeed();
    const p = previewRegister(m, "contracts", "From,To,Contract status\nNowhere,Nowhere else,draft\n");
    expect(p.items).toEqual([]);
    expect(p.skipped[0]!.reason).toMatch(/No flow from/);
  });

  it("groups the same note into one line with its rows", () => {
    const g = groupNotes([{ row: 2, message: 'Owner "X" matches no role.' }, { row: 3, message: "other" }, { row: 4, message: 'Owner "X" matches no role.' }]);
    expect(g).toEqual([{ message: 'Owner "X" matches no role.', rows: [2, 4] }, { message: "other", rows: [3] }]);
    expect(rowsLabel([2])).toBe("row 2");
    expect(rowsLabel([2, 4])).toBe("rows 2 and 4");
    expect(rowsLabel([2, 3, 4])).toBe("rows 2, 3 and 4");
    expect(rowsLabel([2, 3, 4, 5, 6, 7, 8])).toBe("rows 2, 3, 4, 5, 6 and 2 more");
    expect(groupSkipped([{ row: 2, reason: "a" }, { row: 3, reason: "a" }])).toEqual([{ message: "a", rows: [2, 3] }]);
  });

  it("the preview of a real export shows each missing owner once", async () => {
    const src = createSeed();
    const blank = emptied(); blank.roles = []; // no roles at all: every owner is unknown
    const C = ImportRoute.options.component as () => ReactNode;
    useGov.setState({ model: blank });
    render(<C />);
    fireEvent.click(screen.getByTestId("regimport-kind-processing"));
    fireEvent.change(screen.getByTestId("regimport-text"), { target: { value: exportProcessingCsv(src) } });
    const notes = await screen.findByTestId("regimport-notes");
    const lines = [...notes.querySelectorAll("li")].map((li) => li.textContent ?? "");
    const owners = lines.filter((l) => /^Owner "/.test(l));
    expect(new Set(owners.map((l) => l.replace(/\s*\(.*$/, ""))).size).toBe(owners.length);
    expect(lines.some((l) => /\(rows? /.test(l))).toBe(true);
  });
});
