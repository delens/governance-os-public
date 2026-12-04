import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextAfterImport } from "@/domain/engine/after-import";
import { applySheet, previewSheet, SAMPLES } from "@/domain/engine/sheet-import";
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
import { Route as ImportRoute } from "@/routes/import";
import { Route as RegistersRoute } from "@/routes/registers";
const show = (r: { options: { component?: unknown } }) => { const C = r.options.component as () => ReactNode; return render(<C />); };

beforeEach(() => { page.search = {}; localStorage.clear(); useGov.setState({ model: createBlankModel() }); Element.prototype.scrollIntoView = vi.fn(); window.scrollTo = vi.fn() as never; });
afterEach(cleanup);

describe("nextAfterImport", () => {
  it("after data elements into an empty glossary: import terms first, and always ends with Review", () => {
    const m = createBlankModel(); applySheet(m, previewSheet(m, "cdes", SAMPLES.cdes, "Sales"));
    const s = nextAfterImport(m, "cdes");
    expect(s[0]).toMatchObject({ id: "terms", importKind: "terms" });
    expect(s[s.length - 1]!.id).toBe("review");
    expect(s.length).toBeLessThanOrEqual(4);
  });
  it("after terms: points at elements with no approved term and drafts, with counts from the model", () => {
    const m = createBlankModel(); applySheet(m, previewSheet(m, "cdes", SAMPLES.cdes, "Sales")); applySheet(m, previewSheet(m, "terms", SAMPLES.terms, "Sales"));
    const s = nextAfterImport(m, "terms");
    const link = s.find((x) => x.id === "link")!;
    const covered = new Set(m.terms.filter((t) => t.status === "Approved").flatMap((t) => t.cdeIds));
    const open = m.cdes.filter((c) => !covered.has(c.id)).length;
    expect(link.text).toContain(`${open} data element`);
    expect(s.some((x) => x.id === "drafts")).toBe(true);
  });
  it("after terms with no elements: asks for the elements", () => {
    const m = createBlankModel(); applySheet(m, previewSheet(m, "terms", SAMPLES.terms, "Sales"));
    expect(nextAfterImport(m, "terms")[0]).toMatchObject({ id: "cdes", importKind: "cdes" });
  });
  it("flags unowned elements and thin lineage", () => {
    const m = createBlankModel(); applySheet(m, previewSheet(m, "cdes", "Name,Domain\nA,Sales\nB,Sales\n", "Sales"));
    const ids = nextAfterImport(m, "cdes").map((x) => x.id);
    expect(ids).toContain("owners"); expect(ids).toContain("lineage");
  });
  it("a complete demo model needs little: just Review", () => {
    const m = createSeed(); m.terms.forEach((t) => { t.ownerRoleId ??= m.roles[0]!.id; });
    const ids = nextAfterImport(m, "terms").map((x) => x.id);
    expect(ids[ids.length - 1]).toBe("review");
  });
});

describe("import page next steps", () => {
  it("shows what to do next after an import and the terms step switches the page to terms", async () => {
    show(ImportRoute);
    fireEvent.click(screen.getByTestId("import-kind-cdes"));
    fireEvent.click(screen.getByTestId("import-sample-try"));
    await screen.findByTestId("import-summary");
    fireEvent.click(screen.getByTestId("import-apply"));
    const next = await screen.findByTestId("import-next");
    expect(next.textContent).toContain("Import your glossary terms next");
    fireEvent.click(screen.getByTestId("import-next-terms"));
    await waitFor(() => expect(screen.getByTestId("import-kind-terms").getAttribute("aria-checked")).toBe("true"));
    expect(screen.queryByTestId("import-done")).toBeNull();
  });
});

describe("registers find records by owner and status", () => {
  beforeEach(() => { useGov.getState().resetDemo(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never; });
  it("'no owner' keeps only unowned master entities; a role name keeps that owner's", () => {
    useGov.getState().edit((x) => { x.masterEntities![0]!.ownerRoleId = null as never; });
    const m = useGov.getState().model;
    const unowned = m.masterEntities!.filter((e) => !e.ownerRoleId).length;
    page.search = { tab: "master", q: "no owner" };
    show(RegistersRoute);
    expect(screen.getByTestId("list-count").textContent).toBe(`${unowned} of ${m.masterEntities!.length}`);
  });
  it("document status words filter the documents register", () => {
    useGov.getState().edit((x) => { x.documents![0]!.status = "in-review"; });
    const m = useGov.getState().model;
    const n = m.documents!.filter((d) => d.status === "in-review").length;
    page.search = { tab: "documents", q: "in review" };
    show(RegistersRoute);
    expect(Number(screen.getByTestId("list-count").textContent!.split(" of ")[0])).toBeGreaterThanOrEqual(n);
  });
});
