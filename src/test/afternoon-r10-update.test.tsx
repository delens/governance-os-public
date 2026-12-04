import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyRegister, applyRegisterUpdates, previewRegister } from "@/domain/engine/register-import";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { exportCdesCsv, exportCodeListsCsv, exportDocumentsCsv, exportMasterCsv, exportProcessingCsv, exportReportsCsv, exportRetentionCsv, exportTermsCsv } from "@/domain/engine/sheet-export";
import { parseTable } from "@/domain/engine/sheet-import";
import { toCsv } from "@/domain/engine/sheet-export";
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

/** Re-write one cell of an exported file. */
function editCsv(csv: string, row: number, column: string, value: string): string {
  const t = parseTable(csv);
  const at = t[0]!.indexOf(column);
  expect(at).toBeGreaterThanOrEqual(0);
  t[row]![at] = value;
  return toCsv(t[0]!, t.slice(1));
}

describe("update in place: glossary terms and data elements", () => {
  it("an export of the same model has nothing to update", () => {
    const m = createSeed();
    for (const kind of ["terms", "cdes"] as const) {
      const p = previewSheet(m, kind, kind === "terms" ? exportTermsCsv(m) : exportCdesCsv(m), "Operations", new Date(), { update: true });
      expect(p.items).toEqual([]);
      expect(p.updates).toEqual([]);
      expect(p.unchanged).toBe((kind === "terms" ? m.terms : m.cdes).length);
      expect(p.skipped).toEqual([]);
    }
  });
  it("default is safe: matching rows are skipped and nothing changes without the opt-in", () => {
    const m = createSeed();
    const before = JSON.stringify(m.terms);
    const p = previewSheet(m, "terms", editCsv(exportTermsCsv(m), 1, "Definition", "A new definition."), "Operations");
    expect(p.updates.length).toBe(1);
    expect(p.updates[0]!.changes[0]).toMatchObject({ column: "Definition", to: "A new definition." });
    expect(p.skipped.length).toBe(m.terms.length);
    applySheet(m, p);
    expect(JSON.stringify(m.terms)).toBe(before);
  });
  it("with the opt-in the changed fields are applied, history and date follow a status change", () => {
    const m = createSeed();
    const t0 = m.terms.find((t) => t.status !== "Approved" && t.definition)!;
    const idx = m.terms.indexOf(t0) + 1;
    const csv = editCsv(exportTermsCsv(m), idx, "Status", "Approved");
    const p = previewSheet(m, "terms", csv, "Operations", new Date("2026-12-04T10:00:00Z"), { update: true });
    expect(p.updates.map((u) => u.name)).toEqual([t0.name]);
    const h = t0.history.length;
    const r = applySheet(m, p, { update: true });
    expect(r.updated).toBe(1);
    expect(t0.status).toBe("Approved");
    expect(t0.history.length).toBe(h + 1);
    expect(t0.updated).toBe("2026-12-04");
    expect(m.terms.length).toBe(createSeed().terms.length);
  });
  it("an empty cell never clears a field and an unknown owner keeps the old one", () => {
    const m = createSeed();
    const t = m.terms.find((x) => x.ownerRoleId && x.definition)!;
    const owner = t.ownerRoleId;
    const def = t.definition;
    const csv = "Name,Definition,Owner,Status\n" + `"${t.name}",,Nobody Such,Bogus\n`;
    const p = previewSheet(m, "terms", csv, "Operations", new Date(), { update: true });
    expect(p.updates).toEqual([]);
    expect(p.unchanged).toBe(1);
    expect(p.warnings.map((w) => w.message).join(" ")).toMatch(/existing value is kept/);
    applySheet(m, p, { update: true });
    expect(t.ownerRoleId).toBe(owner);
    expect(t.definition).toBe(def);
  });
  it("new and matching rows can be mixed; list columns compare without order", () => {
    const m = createSeed();
    const c = m.cdes[0]!;
    const wasCertified = c.certified;
    const csv = `Name,Reports,Certified\n"${c.name}","${[...c.regulatoryReports].reverse().join("; ")}",\nBrand new element,,yes\n`;
    const p = previewSheet(m, "cdes", csv, "Operations", new Date(), { update: true });
    expect(p.items.length).toBe(1);
    expect(p.unchanged).toBe(1);
    const p2 = previewSheet(m, "cdes", `Name,Certified\n"${c.name}",${wasCertified ? "no" : "yes"}\n`, "Operations", new Date(), { update: true });
    expect(p2.updates[0]!.changes).toEqual([{ column: "Certified", from: wasCertified ? "yes" : "no", to: wasCertified ? "no" : "yes" }]);
    applySheet(m, p2, { update: true });
    expect(m.cdes[0]!.certified).toBe(!wasCertified);
  });
});

describe("update in place: registers", () => {
  it.each([
    ["master", exportMasterCsv],
    ["reference", exportCodeListsCsv],
    ["reports", exportReportsCsv],
    ["documents", exportDocumentsCsv],
    ["processing", exportProcessingCsv],
    ["retention", exportRetentionCsv],
  ] as const)("%s: an export of the same model has nothing to update", (kind, exporter) => {
    const m = createSeed();
    const p = previewRegister(m, kind, exporter(m), { update: true });
    expect(p.items).toEqual([]);
    expect(p.updates).toEqual([]);
    expect(p.unchanged).toBeGreaterThan(0);
    expect(p.skipped).toEqual([]);
  });
  it("a changed cell shows old and new, is skipped by default and applied with the opt-in", () => {
    const m = createSeed();
    const rep = m.reports![0]!;
    const was = rep.status;
    const target = was === "in-review" ? "published" : "in-review";
    const csv = editCsv(exportReportsCsv(m), 1, "Status", target);
    const off = previewRegister(m, "reports", csv);
    expect(off.updates.length).toBe(1);
    expect(off.skipped.length).toBe(m.reports!.length);
    const before = JSON.stringify(m.reports);
    applyRegister(m, off);
    expect(JSON.stringify(m.reports)).toBe(before);
    const on = previewRegister(m, "reports", csv, { update: true });
    expect(on.updates[0]!.changes.length).toBe(1);
    expect(on.updates[0]!.changes[0]!.column).toBe("Status");
    expect(applyRegisterUpdates(m, on)).toBe(1);
    expect(m.reports![0]!.status).toBe(target);
    expect(m.reports!.length).toBe(createSeed().reports!.length);
  });
  it("owner by role name is shown by name and an unknown owner keeps the old one", () => {
    const m = createSeed();
    const rec = m.processingActivities![0]!;
    const other = m.roles.find((r) => r.id !== rec.ownerRoleId)!;
    const p = previewRegister(m, "processing", editCsv(exportProcessingCsv(m), 1, "Owner", other.name), { update: true });
    expect(p.updates[0]!.changes.find((c) => c.column === "Owner")!.to).toBe(other.name);
    applyRegisterUpdates(m, p);
    expect(rec.ownerRoleId).toBe(other.id);
    const keep = rec.ownerRoleId;
    const bad = previewRegister(m, "processing", editCsv(exportProcessingCsv(m), 1, "Owner", "Nobody Such"), { update: true });
    expect(bad.updates).toEqual([]);
    expect(bad.warnings[0]!.message).toMatch(/existing value is kept/);
    applyRegisterUpdates(m, bad);
    expect(rec.ownerRoleId).toBe(keep);
  });
});

describe("update in place: the Import page", () => {
  it("the toggle is off by default, summary counts, apply adds only; turning it on updates", () => {
    const m = createSeed();
    const csv = editCsv(exportTermsCsv(m), 1, "Definition", "Changed in the sheet.") + "Brand new term,Fresh,Sales\r\n";
    // header has 10 columns; the extra row is shorter, which the parser tolerates
    useGov.setState({ model: m });
    const C = ImportRoute.options.component as () => ReactNode;
    render(<C />);
    fireEvent.change(screen.getByTestId("import-text"), { target: { value: csv } });
    const sum = screen.getByTestId("import-summary").textContent!;
    expect(sum).toMatch(/1 to add, 1 to update \(1 field changed\) if you turn updating on, \d+ unchanged/);
    const toggle = screen.getByTestId("import-update-toggle") as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(screen.queryByTestId("import-update-changes")).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByTestId("import-update-changes").textContent).toContain("Changed in the sheet.");
    expect(screen.getByTestId("import-summary").textContent).not.toMatch(/if you turn updating on/);
    expect(screen.getByTestId("import-apply").textContent).toMatch(/Add 1 term and update 1/);
    fireEvent.click(screen.getByTestId("import-apply"));
    const now = useGov.getState().model!;
    expect(now.terms.find((t) => t.name === createSeed().terms[0]!.name)!.definition).toBe("Changed in the sheet.");
    expect(now.terms.some((t) => t.name === "Brand new term")).toBe(true);
    expect(screen.getByTestId("import-done").textContent).toMatch(/and updated 1/);
  });
  it("registers card: off by default adds nothing for matched rows", () => {
    const m = createSeed();
    useGov.setState({ model: m });
    const C = ImportRoute.options.component as () => ReactNode;
    render(<C />);
    fireEvent.click(screen.getByTestId("regimport-kind-reports"));
    fireEvent.change(screen.getByTestId("regimport-text"), { target: { value: editCsv(exportReportsCsv(m), 1, "Status", "in-review") } });
    expect(screen.getByTestId("regimport-summary").textContent).toMatch(/0 to add/);
    expect((screen.getByTestId("regimport-update-toggle") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("regimport-apply") as HTMLButtonElement).disabled).toBe(true);
  });
});
