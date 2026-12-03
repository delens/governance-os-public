import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";
import { missionForControl, missionForKpi } from "@/domain/engine/links";
import { readPendingDiagnostic } from "@/lib/pending-diagnostic";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ shareId: "local", tab: "controls", navigate: vi.fn(), fetchDiagnostic: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({
    options,
    useParams: () => ({ shareId: page.shareId }),
    useSearch: () => ({ tab: page.tab }),
    useNavigate: () => page.navigate,
  }),
  useRouterState: () => "/configure",
  Link: ({ children, to, onClick }: { children: ReactNode; to: string; onClick?: () => void }) => <a href={to} onClick={(event) => { event.preventDefault(); onClick?.(); }}>{children}</a>,
}));
vi.mock("@/components/gov/PublicShell", () => ({ PublicShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/gov/DiagnosticReport", () => ({ DiagnosticReport: () => null }));
vi.mock("@/components/gov/charts", () => ({ Sparkline: () => null }));
vi.mock("@/lib/cloud/diagnostics", () => ({ fetchDiagnostic: page.fetchDiagnostic, attachDiagnosticEmail: vi.fn() }));
vi.mock("@/lib/cloud/session", () => ({ useAuth: () => ({ user: null, createAndOpen: vi.fn() }) }));

import { Route as ResultsRoute } from "@/routes/results.$shareId";
import { Route as ConfigureRoute } from "@/routes/configure";
import { PendingDiagnosticCard } from "@/components/gov/PendingDiagnostic";

const payload = {
  answers: { "d-owner": 1, "d-quality": 3 },
  notes: { "d-owner": "The product master has no named owner" },
  confidence: { "d-owner": "high" as const },
};

function renderResults() {
  const Component = ResultsRoute.options.component;
  if (!Component) throw new Error("Results page missing");
  return render(<Component />);
}

function renderConfigure() {
  const Component = ConfigureRoute.options.component;
  if (!Component) throw new Error("Controls page missing");
  return render(<Component />);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  page.shareId = "local";
  page.tab = "controls";
  page.navigate.mockReset();
  page.fetchDiagnostic.mockReset();
  useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("results next steps without an account", () => {
  it.each(["local", "shared-result"])("imports %s answers, notes and confidence into a browser model and opens Start here", async (shareId) => {
    page.shareId = shareId;
    if (shareId === "local") sessionStorage.setItem("govos-public-diagnostic", JSON.stringify({ shareId, ...payload }));
    else page.fetchDiagnostic.mockResolvedValue({ shareId, ...payload, hasEmail: true });
    renderResults();
    fireEvent.click(await screen.findByRole("button", { name: "Start my model from these answers" }));
    const model = useGov.getState().model;
    expect(model.kind).toBe("own");
    expect(model.answers).toEqual(payload.answers);
    expect(model.diagnosticNotes).toEqual(payload.notes);
    expect(model.diagnosticConfidence).toEqual(payload.confidence);
    expect(model.cdes).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem("govos-state-v1") ?? "{}").state.model.answers).toEqual(payload.answers);
    expect(readPendingDiagnostic()).toBeNull();
    expect(page.navigate).toHaveBeenCalledWith({ to: "/overview" });
    if (shareId === "local") expect(page.fetchDiagnostic).not.toHaveBeenCalled();
  });

  it("loads the demo and preserves shared answers for the pending card, which can apply them later", async () => {
    page.shareId = "shared-result";
    page.fetchDiagnostic.mockResolvedValue({ shareId: page.shareId, ...payload, hasEmail: true });
    useGov.getState().startOwn();
    renderResults();
    fireEvent.click(await screen.findByRole("button", { name: "Look around the Halvard Group demo first" }));
    expect(useGov.getState().model.kind).not.toBe("own");
    expect(useGov.getState().model.orgName).toBe("Halvard Group");
    expect(readPendingDiagnostic()).toEqual(payload);
    expect(page.navigate).toHaveBeenCalledWith({ to: "/overview" });
    cleanup();
    render(<PendingDiagnosticCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Use my diagnostic" }));
    await waitFor(() => expect(useGov.getState().model.answers).toEqual(payload.answers));
    expect(useGov.getState().model.kind).toBe("own");
    expect(readPendingDiagnostic()).toBeNull();
  });

  it("keeps the shared answers ready when the visitor chooses sign-in", async () => {
    page.shareId = "shared-result";
    page.fetchDiagnostic.mockResolvedValue({ shareId: page.shareId, ...payload, hasEmail: true });
    const before = useGov.getState().model;
    renderResults();
    fireEvent.click(await screen.findByRole("link", { name: "Sign in to keep your work safe" }));
    expect(readPendingDiagnostic()).toEqual(payload);
    expect(useGov.getState().model).toEqual(before);
  });
});

describe("unlinked mission lists", () => {
  it("leaves existing controls unassigned until a mission is picked in the list", async () => {
    const model = createSeed();
    const control = model.controls[0];
    if (!control) throw new Error("Seed control missing");
    control.linkedProcessId = "custom-process";
    delete control.missionId;
    useGov.getState().importModel(model);
    renderConfigure();
    const list = screen.getByRole("region", { name: "Controls without a mission" });
    const picker = within(list).getByRole("combobox", { name: `Link control ${control.name} to a mission` });
    expect(useGov.getState().model.controls.find((c) => c.id === control.id)?.missionId).toBeUndefined();
    expect(useGov.getState().model.version).toBe(model.version);
    expect(within(list).getAllByRole("combobox")).toHaveLength(model.controls.filter((c) => !missionForControl(c)).length);
    fireEvent.keyDown(picker, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Trust the data" }));
    const updated = useGov.getState().model.controls.find((c) => c.id === control.id);
    expect(updated?.missionId).toBe("trust");
    expect(updated && missionForControl(updated)?.id).toBe("trust");
    expect(screen.queryByRole("combobox", { name: `Link control ${control.name} to a mission` })).toBeNull();
    expect(useGov.getState().model.version).toBe(model.version + 1);
  });

  it("lists only unlinked measures and links a chosen measure without changing the others", async () => {
    page.tab = "kpis";
    const model = createSeed();
    // Every demo KPI is live now, so add a manual one.
    model.kpis.push({ id: "k-manual", name: "Stewards trained this quarter", formula: "Count of stewards who completed training", target: 10, current: 4, unit: "people", direction: "higher", history: [] });
    const measure = model.kpis.find((k) => !k.metric);
    if (!measure) throw new Error("Manual seed measure missing");
    delete measure.missionId;
    useGov.getState().importModel(model);
    renderConfigure();
    const list = screen.getByRole("region", { name: "Measures without a mission" });
    const picker = within(list).getByRole("combobox", { name: `Link measure ${measure.name} to a mission` });
    expect(within(list).getAllByRole("combobox")).toHaveLength(model.kpis.filter((k) => !missionForKpi(k)).length);
    expect(useGov.getState().model.kpis.find((k) => k.id === measure.id)?.missionId).toBeUndefined();
    fireEvent.keyDown(picker, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Make it stick" }));
    expect(useGov.getState().model.kpis.find((k) => k.id === measure.id)?.missionId).toBe("stick");
    expect(screen.queryByRole("combobox", { name: `Link measure ${measure.name} to a mission` })).toBeNull();
    expect(useGov.getState().model.kpis.filter((k) => k.id !== measure.id)).toEqual(model.kpis.filter((k) => k.id !== measure.id));
  });
});