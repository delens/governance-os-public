import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { useGov } from "@/store/model";
import { DqScorecard } from "@/components/gov/DqScorecard";

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});
const setPhone = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
beforeEach(() => { localStorage.clear(); useGov.getState().resetDemo(); });
afterEach(() => { cleanup(); setPhone(false); });

describe("night round B25: the quality scorecard on a phone", () => {
  it("each dimension is one line: name, rules and minimum, pass rate on the right", () => {
    setPhone(true);
    render(<DqScorecard m={useGov.getState().model} />);
    const list = screen.getByTestId("scorecard-phone-list");
    expect(list.children.length).toBeGreaterThan(3);
    expect(list.textContent).toMatch(/Completeness\d+ rules · minimum [\d.]+%/);
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("the four figures sit two by two on a phone", () => {
    setPhone(true);
    render(<DqScorecard m={useGov.getState().model} />);
    expect(screen.getByTestId("scorecard-stats").className).toContain("grid-cols-2");
  });
  it("larger screens keep the table", () => {
    setPhone(false);
    render(<DqScorecard m={useGov.getState().model} />);
    expect(screen.queryByTestId("scorecard-phone-list")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();
  });
});
