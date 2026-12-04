import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBlankModel } from "@/domain/engine/from-answers";
import { createSeed } from "@/domain/seed";
import { BACKUP_KEY } from "@/lib/backup";
import { useGov } from "@/store/model";

const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => nav.navigate }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { BackupNudge } from "@/components/gov/BackupNudge";
import { QuickSearch } from "@/components/gov/QuickSearch";

beforeEach(() => {
  localStorage.clear();
  nav.navigate.mockReset();
  useGov.getState().resetDemo();
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
});
afterEach(cleanup);

describe("BackupNudge", () => {
  it("stays hidden for a barely started model, shows after ten changes, and resets after saving", async () => {
    const m = { ...createBlankModel(), version: 3 };
    const { rerender } = render(<BackupNudge model={m} />);
    expect(screen.queryByTestId("backup-nudge")).toBeNull();
    rerender(<BackupNudge model={{ ...m, version: 14 }} />);
    const btn = await screen.findByTestId("backup-nudge");
    expect(btn.getAttribute("title")).toContain("lives only in this browser");
    fireEvent.click(btn);
    await waitFor(() => expect(screen.queryByTestId("backup-nudge")).toBeNull());
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY)!).version).toBe(14);
    expect(localStorage.getItem(BACKUP_KEY)).not.toContain("terms");
  });
  it("never shows on the demo", () => {
    render(<BackupNudge model={{ ...createSeed(), version: 400 }} />);
    expect(screen.queryByTestId("backup-nudge")).toBeNull();
  });
});

describe("QuickSearch", () => {
  it("opens with Ctrl+K, lists pages first, finds a term and goes to the filtered glossary", async () => {
    render(<QuickSearch />);
    expect(screen.queryByTestId("quick-search-input")).toBeNull();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const input = await screen.findByTestId("quick-search-input");
    expect(screen.getByText("Go to")).toBeInTheDocument();
    const term = useGov.getState().model.terms[0]!;
    fireEvent.change(input, { target: { value: term.name } });
    const hit = (await screen.findAllByText(new RegExp(`^${term.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)))[0]!;
    fireEvent.click(hit);
    expect(nav.navigate).toHaveBeenCalledWith({ to: "/catalog", search: { tab: "glossary", q: term.name } });
  });
  it("says so when nothing matches", async () => {
    render(<QuickSearch />);
    fireEvent.click(screen.getByTestId("quick-search-open"));
    fireEvent.change(await screen.findByTestId("quick-search-input"), { target: { value: "zzqxj" } });
    expect(await screen.findByText(/Nothing matches/)).toBeInTheDocument();
  });
});
