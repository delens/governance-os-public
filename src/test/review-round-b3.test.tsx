import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";

const page = vi.hoisted(() => ({ tab: "master", navigate: vi.fn(), save: vi.fn(() => Promise.resolve()) }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ tab: page.tab }), useNavigate: () => page.navigate }),
  useRouterState: () => "/registers",
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/cloud/persist", async (orig) => ({ ...(await orig<object>()), saveWorkspace: page.save }));

import { Route as RegistersRoute } from "@/routes/registers";

const Registers = (RegistersRoute as unknown as { options: { component: () => ReactNode } }).options.component;

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { page.save.mockClear(); useGov.getState().importModel(createSeed()); });

describe("review round B3: every register reads first, edits in a drawer", () => {
  it.each([["master", "Material / SKU"], ["reference", null], ["retention", null], ["reports", null], ["documents", null]])("%s shows facts and an Edit button, no inline inputs", (tab, name) => {
    page.tab = tab;
    render(<Registers />);
    const edits = screen.getAllByRole("button", { name: /^Edit / });
    expect(edits.length).toBeGreaterThan(2);
    if (name) expect(screen.getByRole("button", { name: `Edit ${name}` })).toBeTruthy();
    expect(document.querySelectorAll("main input, [data-testid$='-row'] input").length).toBe(0);
  });
  it("opens the drawer with every field and saves an edit", () => {
    page.tab = "master";
    render(<Registers />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Material / SKU" }));
    const rule = screen.getByLabelText("Match rule for Material / SKU") as HTMLInputElement;
    fireEvent.change(rule, { target: { value: "Same manufacturer part number and unit" } });
    fireEvent.blur(rule);
    expect(useGov.getState().model.masterEntities!.find((e) => e.name === "Material / SKU")!.matchRule).toBe("Same manufacturer part number and unit");
  });
  it("names what a record still lacks", () => {
    useGov.getState().edit((m) => { m.retentionRules![0]!.ownerRoleId = null; m.retentionRules![0]!.basis = ""; });
    page.tab = "retention";
    render(<Registers />);
    expect(screen.getAllByTestId("record-gaps")[0]!.textContent).toContain("owner, why this period");
  });
});
