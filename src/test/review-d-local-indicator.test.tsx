import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createBlankModel, createSeed } from "@/domain/seed";
import { BACKUP_KEY, exportAgo, unsavedEdits } from "@/lib/backup";
import { SavedIndicator, UnsavedWarning } from "@/components/gov/SavedIndicator";

vi.mock("@/lib/save-file", () => ({ saveModelFile: vi.fn() }));
import { saveModelFile } from "@/lib/save-file";

afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });
const now = new Date("2026-12-07T12:00:00Z");

describe("review D: how long ago the last export was", () => {
  it("says never, just now, minutes, hours, days", () => {
    expect(exportAgo(null, now)).toBe("never");
    expect(exportAgo("2026-12-07T11:59:00Z", now)).toBe("just now");
    expect(exportAgo("2026-12-07T11:30:00Z", now)).toBe("30 min ago");
    expect(exportAgo("2026-12-07T09:00:00Z", now)).toBe("3 h ago");
    expect(exportAgo("2026-12-06T09:00:00Z", now)).toBe("1 day ago");
    expect(exportAgo("2026-12-01T09:00:00Z", now)).toBe("6 days ago");
  });
  it("counts unsaved edits: none for an untouched model, all since the last file otherwise", () => {
    expect(unsavedEdits({ version: 1 }, null)).toBe(0);
    expect(unsavedEdits({ version: 5 }, null)).toBe(4);
    expect(unsavedEdits({ version: 9 }, { version: 6, at: "x" })).toBe(3);
    expect(unsavedEdits({ version: 2 }, { version: 6, at: "x" })).toBe(1);
  });
});

describe("review D: header indicator", () => {
  it("says the model is saved in this browser and the last export was never", () => {
    render(<SavedIndicator model={createSeed()} canExport hideWhenNudging={false} />);
    expect(screen.getByTestId("saved-indicator-text").textContent).toBe("Saved in this browser · last export: never");
  });
  it("shows the age of the last export and exports with one click", () => {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ version: 1, at: new Date(Date.now() - 3 * 3600_000).toISOString() }));
    const m = createSeed();
    render(<SavedIndicator model={m} canExport hideWhenNudging={false} />);
    expect(screen.getByTestId("saved-indicator-text").textContent).toBe("Saved in this browser · last export: 3 h ago");
    fireEvent.click(screen.getByTestId("saved-indicator-export"));
    expect(saveModelFile).toHaveBeenCalledWith(m);
  });
  it("steps aside for the orange save button when the model has many unsaved changes", () => {
    render(<SavedIndicator model={{ ...createBlankModel(), kind: "own", version: 20 }} canExport hideWhenNudging />);
    expect(screen.queryByTestId("saved-indicator")).toBeNull();
  });
  it("has no export button where exporting is not allowed", () => {
    render(<SavedIndicator model={createSeed()} canExport={false} hideWhenNudging={false} />);
    expect(screen.queryByTestId("saved-indicator-export")).toBeNull();
  });
});

describe("review D: warning before reset or switching model", () => {
  it("is silent when nothing would be lost", () => {
    render(<UnsavedWarning model={createSeed()} canExport />);
    expect(screen.queryByTestId("unsaved-warning")).toBeNull();
  });
  it("counts the edits no file holds and offers to save first", () => {
    const m = { ...createSeed(), version: 8 };
    render(<UnsavedWarning model={m} canExport />);
    expect(screen.getByTestId("unsaved-warning").textContent).toContain("7 changes are not saved to a file and you have not exported a file yet");
    fireEvent.click(screen.getByTestId("unsaved-save-first"));
    expect(saveModelFile).toHaveBeenCalledWith(m);
  });
  it("is silent again when a file was saved at this version", () => {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ version: 8, at: new Date().toISOString() }));
    render(<UnsavedWarning model={{ ...createSeed(), version: 8 }} canExport />);
    expect(screen.queryByTestId("unsaved-warning")).toBeNull();
  });
  it("is wired into the reset dialog and the switch-model dialog", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/components/gov/AppShell.tsx", "utf8")).toContain("<UnsavedWarning model={model}");
    expect(readFileSync("src/components/gov/StartHere.tsx", "utf8")).toContain("<UnsavedWarning model={m}");
  });
});
