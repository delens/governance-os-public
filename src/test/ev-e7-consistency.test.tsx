import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cleanup, render, screen, act } from "@testing-library/react";
import { TourDialog } from "@/components/gov/Tour";

const src = (p: string) => readFileSync(`src/${p}`, "utf8");
afterEach(() => { cleanup(); localStorage.clear(); document.body.innerHTML = ""; });

describe("evening E7: same words and scales on every page; no tour on a missing page", () => {
  it("Start here shows health out of 100, like the pack and report", () => {
    expect(src("routes/overview.tsx")).toContain('value={ready.scored ? `${health}/100` : "—"}');
  });
  it("measures are called Measures (KPIs) where the tab and the dashboard card name them", () => {
    expect(src("routes/configure.tsx")).toContain('<TabsTrigger value="kpis">Measures (KPIs)</TabsTrigger>');
    expect(src("routes/overview.tsx")).toContain("<CardTitle>Measures (KPIs)</CardTitle>");
  });
  it("the first-run tour opens on a real page", async () => {
    render(<TourDialog />);
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });
  it("the first-run tour waits when the page is not found", async () => {
    render(<TourDialog suppressAuto />);
    expect(screen.queryByRole("dialog")).toBeNull();
    const marker = document.createElement("div"); marker.setAttribute("data-testid", "not-found"); document.body.appendChild(marker);
    render(<TourDialog />);
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
