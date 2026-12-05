import { describe, expect, it } from "vitest";
import { createSeed, createBlankModel } from "@/domain/seed";
import { currencyNote, formatMoney } from "@/domain/engine/cost";

describe("review-b R6: currency is never a silent relabel", () => {
  it("the demo's figures stay in euros even if a currency was set", () => {
    const m = { ...createSeed(), currency: "SEK" as const };
    expect(formatMoney(m, 89500)).toBe("€89,500");
    expect(currencyNote(m)).toBeNull();
  });
  it("an own model shows its currency as entered, with a note that nothing is converted", () => {
    const m = { ...createBlankModel(), kind: "own" as const, currency: "PLN" as const };
    expect(formatMoney(m, 1000)).toMatch(/PLN|zł/);
    expect(currencyNote(m)).toBe("Amounts in PLN as entered. Nothing is converted.");
    expect(currencyNote({ ...m, currency: "EUR" })).toBeNull();
  });
});
