import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compareModels, diffDigest } from "@/domain/engine/compare";
import { roleItems, roleItemsCsv, roleReferences } from "@/domain/engine/roles";
import { modelFileText } from "@/domain/engine/model-file";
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
import { CompareCard } from "@/components/gov/CompareCard";

beforeEach(() => {
  page.search = { tab: "roles" }; localStorage.clear(); useGov.getState().resetDemo();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
  vi.mocked(download).mockReset();
});
afterEach(cleanup);

describe("role items (my items)", () => {
  it("lists what a role is named on with a link to open each, and matches roleReferences", () => {
    const m = createSeed();
    const id = m.cdes.find((c) => c.ownerRoleId)!.ownerRoleId!;
    const items = roleItems(m, id);
    expect(items.length).toBe(roleReferences(m, id).length);
    const cde = items.find((i) => i.kind === "Critical data element")!;
    expect(cde.to).toBe("/design");
    expect(cde.search).toEqual({ tab: "model", q: cde.label });
    const csv = roleItemsCsv(items);
    expect(csv.startsWith("\uFEFFType,Item")).toBe(true);
    expect(csv.trimEnd().split("\r\n").length).toBe(items.length + 1);
  });
  it("a role with nothing has an empty list", () => {
    const m = createSeed();
    m.roles.push({ id: "r-empty", name: "Nobody", bodyId: "", holder: null, capacity: 0, template: true });
    expect(roleItems(m, "r-empty")).toEqual([]);
  });
  it("the role sheet shows the items and downloads them", async () => {
    const m = useGov.getState().model;
    const id = m.cdes.find((c) => c.ownerRoleId)!.ownerRoleId!;
    const name = m.roles.find((r) => r.id === id)!.name;
    render(<>{(() => { const C = DesignRoute.options.component as () => ReactNode; return <C />; })()}</>);
    fireEvent.click((await screen.findAllByText(name))[0]!);
    const box = await screen.findByTestId("role-items");
    expect(box.textContent).toContain("What this role answers for");
    expect(box.querySelectorAll("a").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId("role-items-csv"));
    expect(vi.mocked(download).mock.calls[0]![0]).toMatch(/-items\.csv$/);
  });
});

describe("committee digest of the compare", () => {
  it("is short, plain text with the headline, the numbers and one line per changed area", () => {
    const before = createSeed(); const now = structuredClone(before);
    now.version = before.version + 1;
    now.cdes[0]!.certified = !now.cdes[0]!.certified;
    now.terms.push({ ...now.terms[0]!, id: "t-new", name: "Brand new term" });
    const d = compareModels(before, now);
    const text = diffDigest(d, "model-1.json");
    const lines = text.split("\n");
    expect(lines[0]).toContain("model-1.json");
    expect(lines[0]).toContain(`${d.total} differences`);
    expect(lines[1]).toMatch(/^Model health \d+ to \d+/);
    expect(text).toContain("+ Brand new term");
    expect(lines.length).toBe(2 + d.groups.filter((g) => g.added.length + g.removed.length + g.changed.length > 0).length);
    expect(text.length).toBeLessThan(900);
  });
  it("says so when nothing changed", () => {
    const m = createSeed();
    expect(diffDigest(compareModels(m, structuredClone(m)))).toContain("nothing has changed");
  });
  it("the card copies the summary to the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CompareCard />);
    const m = useGov.getState().model;
    const saved = structuredClone(m); saved.cdes[0]!.certified = !saved.cdes[0]!.certified;
    const file = new File([modelFileText(saved)], "old.json", { type: "application/json" });
    fireEvent.change(screen.getByTestId("compare-file"), { target: { files: [file] } });
    await screen.findByTestId("compare-result");
    fireEvent.click(screen.getByTestId("compare-copy"));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(String(writeText.mock.calls[0]![0])).toContain("old.json");
  });
});
