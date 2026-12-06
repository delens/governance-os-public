import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { regulatoryRisk } from "@/domain/engine/pack";

describe("evening E8: an empty model gets no false all-clear in the pack's risk section", () => {
  it("every area reads 'nothing to check yet' when there is nothing to check", () => {
    const rows = regulatoryRisk(createBlankModel());
    expect(rows.map((r) => r.light)).toEqual(["none", "none", "none", "none", "none"]);
    expect(rows.every((r) => !/^(No certified|Every|No serious|Systems possibly)/.test(r.what))).toBe(true);
  });
  it("Halvard's lights are unchanged", () => {
    const rows = regulatoryRisk(createSeed());
    expect(rows.some((r) => r.light === "none")).toBe(false);
    expect(rows.find((r) => r.area === "Report certification")).toBeDefined();
  });
});
