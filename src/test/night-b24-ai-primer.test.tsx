import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AiActPrimer } from "@/components/gov/AiActPrimer";

afterEach(cleanup);

describe("night round B24: the AI source explainer is two lines on a phone", () => {
  it("closed: the lead clamps to two lines and the GDPR note hides below sm", () => {
    render(<AiActPrimer />);
    expect(screen.getByTestId("ai-primer-lead").className).toContain("line-clamp-2 sm:line-clamp-none");
    expect(screen.getByTestId("ai-primer-gdpr").className).toContain("hidden sm:block");
  });
  it("Learn more opens everything, on every screen", () => {
    render(<AiActPrimer />);
    fireEvent.click(screen.getByRole("button", { name: /Learn more/ }));
    expect(screen.getByTestId("ai-primer-lead").className).not.toContain("line-clamp-2");
    expect(screen.getByTestId("ai-primer-gdpr").className).not.toContain("hidden");
    expect(screen.getByText(/Regulation \(EU\) 2024\/1689\) sets rules/)).toBeTruthy();
  });
});
