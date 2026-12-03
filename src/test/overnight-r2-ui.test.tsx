import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";
import { modelFileText, parseModelFile } from "@/domain/engine/model-file";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ tab: "master", navigate: vi.fn(), save: vi.fn(() => Promise.resolve()) }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: page.tab }), useNavigate: () => page.navigate }),
  useRouterState: () => "/registers",
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/persist", async (orig) => ({ ...(await orig<object>()), saveWorkspace: page.save }));

import { Route as RegistersRoute } from "@/routes/registers";
import { CloudSync } from "@/lib/cloud/session";

const Registers = (RegistersRoute as unknown as { options: { component: () => ReactNode } }).options.component;

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { page.save.mockClear(); useGov.getState().importModel(createSeed()); });

describe("registers page", () => {
  it("lists the demo master entities and adds a new one", () => {
    page.tab = "master";
    render(<Registers />);
    expect(screen.getByRole("tab", { name: "Master data (5)" })).toBeTruthy();
    expect(screen.getByDisplayValue("Material / SKU")).toBeTruthy();
    const before = useGov.getState().model.version;
    fireEvent.click(screen.getAllByRole("button", { name: /Add master entity/ })[0]!);
    expect(useGov.getState().model.masterEntities).toHaveLength(6);
    expect(useGov.getState().model.version).toBe(before + 1);
  });
  it("warns about personal-data systems that no processing record lists", () => {
    page.tab = "processing";
    render(<Registers />);
    expect(screen.getByRole("status").textContent).toContain("Analytics lake");
  });
  it("shows the empty state for a model without registers", () => {
    page.tab = "reference";
    const m = createSeed();
    m.codeLists = [];
    useGov.getState().importModel(m);
    render(<Registers />);
    expect(screen.getByText("No code lists yet")).toBeTruthy();
  });
});

describe("saving to the cloud", () => {
  const props = { canSave: true, skipSave: { current: false }, onSaving: vi.fn(), onError: vi.fn() };
  it("saves a waiting change when the page is hidden instead of losing it", () => {
    vi.useFakeTimers();
    render(<CloudSync workspaceId="w1" {...props} />);
    act(() => useGov.getState().edit((m) => { m.orgName = "Changed"; }));
    expect(page.save).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    expect(page.save).toHaveBeenCalledTimes(1);
    expect(page.save).toHaveBeenCalledWith("w1", expect.objectContaining({ orgName: "Changed" }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(page.save).toHaveBeenCalledTimes(1);
  });
  it("saves a waiting change to the old workspace when the workspace changes", () => {
    vi.useFakeTimers();
    const { rerender } = render(<CloudSync workspaceId="w1" {...props} />);
    act(() => useGov.getState().edit((m) => { m.orgName = "Edited in w1"; }));
    rerender(<CloudSync workspaceId="w2" {...props} />);
    expect(page.save).toHaveBeenCalledWith("w1", expect.objectContaining({ orgName: "Edited in w1" }));
  });
  it("still debounces normal edits into one save", () => {
    vi.useFakeTimers();
    render(<CloudSync workspaceId="w1" {...props} />);
    act(() => useGov.getState().edit((m) => { m.orgName = "A"; }));
    act(() => useGov.getState().edit((m) => { m.orgName = "B"; }));
    act(() => { vi.advanceTimersByTime(1300); });
    expect(page.save).toHaveBeenCalledTimes(1);
    expect(page.save).toHaveBeenCalledWith("w1", expect.objectContaining({ orgName: "B" }));
  });
});

describe("model versions and legacy files", () => {
  it("saving a stress-test run bumps the version and records the version it tested", () => {
    const v = useGov.getState().model.version;
    const run = { scenarioId: "s", label: "x" } as unknown as Parameters<ReturnType<typeof useGov.getState>["addRun"]>[0];
    useGov.getState().addRun(run);
    const m = useGov.getState().model;
    expect(m.version).toBe(v + 1);
    expect(m.runs.at(-1)!.modelVersion).toBe(v);
  });
  it("applying all fixes is one change", () => {
    const m = createSeed();
    m.cdes[0]!.ownerRoleId = null;
    useGov.getState().importModel(m);
    const v = useGov.getState().model.version;
    useGov.getState().applyAllFixes();
    expect(useGov.getState().model.version).toBe(v + 1);
  });
  it("a legacy file with a blank company name is the person's own model unless it is the demo's content", () => {
    const own = { ...createSeed(), orgName: "", roles: [{ id: "r-x", name: "Owner", bodyId: "b-owners", holder: "Ann", capacity: 50 }] } as Record<string, unknown>;
    delete own["kind"];
    const r1 = parseModelFile(JSON.stringify(own));
    expect(r1.ok && r1.model.kind).toBe("own");
    const demo = { ...createSeed(), orgName: "" } as Record<string, unknown>;
    delete demo["kind"];
    const r2 = parseModelFile(modelFileText(demo as never));
    expect(r2.ok && r2.model.kind).not.toBe("own");
  });
});
